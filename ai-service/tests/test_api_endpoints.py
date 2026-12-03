"""FastAPI endpoint integration tests for health, registration, and recognition."""

from __future__ import annotations

import base64
from dataclasses import dataclass

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.schemas import BoundingBox
from app.services.detector import DetectedFace
from app.services.matcher import l2_normalize


def _make_textured_frame_b64(seed: int) -> str:
    rng = np.random.default_rng(seed)
    img = rng.integers(75, 185, size=(240, 240, 3), dtype=np.uint8)
    bgr = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".png", bgr)
    assert ok
    return base64.b64encode(buf.tobytes()).decode("ascii")


class FakeDetector:
    """Deterministic multi-frame detector for endpoint testing without webcam images."""

    def __init__(self, multi_face: bool = False) -> None:
        self.calls = 0
        self.multi_face = multi_face

    def detect(self, rgb_frame: np.ndarray) -> list[DetectedFace]:
        self.calls += 1
        ear = 0.31 if self.calls % 2 == 1 else 0.20
        nose_x = 0.50 if self.calls % 2 == 1 else 0.53
        face1 = DetectedFace(
            box=BoundingBox(x=30, y=30, width=120, height=120),
            detection_confidence=0.98,
            yaw_ratio=0.04,
            ear=ear,
            nose_norm=(nose_x, 0.5),
            left_eye_center=(110.0, 75.0),
            right_eye_center=(70.0, 75.0),
        )
        if not self.multi_face:
            return [face1]
        face2 = DetectedFace(
            box=BoundingBox(x=10, y=10, width=100, height=100),
            detection_confidence=0.95,
            yaw_ratio=0.02,
            ear=ear,
            nose_norm=(0.25, 0.25),
            left_eye_center=(75.0, 45.0),
            right_eye_center=(45.0, 45.0),
        )
        return [face1, face2]

    def close(self) -> None:
        return None


class FakeEmbedder:
    """Deterministic embedder returning distinct unit vectors per face crop region."""

    def embed(self, rgb_frame, box, left_eye=None, right_eye=None) -> np.ndarray:
        vec = np.zeros(512, dtype=np.float32)
        if box.x >= 25:
            vec[0] = 1.0
            vec[1] = 0.2
        else:
            vec[10] = 1.0
        return l2_normalize(vec)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", "test-secret-key")
    get_settings.cache_clear()
    with TestClient(app) as test_client:
        app.state.detector = FakeDetector(multi_face=False)
        app.state.embedder = FakeEmbedder()
        yield test_client
    get_settings.cache_clear()


def test_health_and_ready_endpoints(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["success"] is True


def test_auth_required_on_biometric_endpoints(client: TestClient):
    res = client.post(
        "/api/v1/faces/validate-and-embed",
        json={
            "student_id": "s1",
            "consent_given": True,
            "frames": [_make_textured_frame_b64(1), _make_textured_frame_b64(2)],
        },
    )
    assert res.status_code == 401


def test_registration_requires_consent(client: TestClient):
    res = client.post(
        "/api/v1/faces/validate-and-embed",
        headers={"X-AI-Service-Key": "test-secret-key"},
        json={
            "student_id": "s1",
            "consent_given": False,
            "frames": [_make_textured_frame_b64(1), _make_textured_frame_b64(2)],
        },
    )
    assert res.status_code == 400
    assert "consent" in res.json()["detail"].lower()


def test_registration_and_recognition_flow(client: TestClient):
    headers = {"X-AI-Service-Key": "test-secret-key"}
    reg_res = client.post(
        "/api/v1/faces/validate-and-embed",
        headers=headers,
        json={
            "student_id": "student_101",
            "consent_given": True,
            "frames": [
                _make_textured_frame_b64(1),
                _make_textured_frame_b64(2),
                _make_textured_frame_b64(3),
            ],
        },
    )
    assert reg_res.status_code == 200
    reg_data = reg_res.json()
    assert reg_data["success"] is True
    assert reg_data["embedding_dim"] == 512
    assert reg_data["liveness"]["passed"] is True
    enrolled_embedding = reg_data["embedding"]

    # Switch detector to multi-face mode (1 enrolled student + 1 unknown face)
    app.state.detector = FakeDetector(multi_face=True)
    rec_res = client.post(
        "/api/v1/faces/recognize",
        headers=headers,
        json={
            "frames": [_make_textured_frame_b64(4), _make_textured_frame_b64(5)],
            "candidates": [
                {"student_id": "student_101", "embedding": enrolled_embedding}
            ],
        },
    )
    assert rec_res.status_code == 200
    rec_data = rec_res.json()
    assert rec_data["faces_detected"] == 2
    assert rec_data["liveness"]["passed"] is True
    statuses = {r["status"] for r in rec_data["results"]}
    assert statuses == {"recognized", "unknown"}
    recognized = [r for r in rec_data["results"] if r["status"] == "recognized"][0]
    assert recognized["student_id"] == "student_101"
    assert recognized["confidence"] >= 0.99


def test_recognition_rejects_static_duplicate_frames(client: TestClient):
    headers = {"X-AI-Service-Key": "test-secret-key"}
    same_frame = _make_textured_frame_b64(9)
    rec_res = client.post(
        "/api/v1/faces/recognize",
        headers=headers,
        json={
            "frames": [same_frame, same_frame],
            "candidates": [],
        },
    )
    assert rec_res.status_code == 200
    data = rec_res.json()
    assert data["liveness"]["passed"] is False
    assert data["results"][0]["status"] == "rejected"


def test_batch_classroom_recognition_returns_photo_index_and_flags(client: TestClient):
    headers = {"X-AI-Service-Key": "test-secret-key"}
    reg_res = client.post(
        "/api/v1/faces/validate-and-embed",
        headers=headers,
        json={
            "student_id": "student_101",
            "consent_given": True,
            "frames": [
                _make_textured_frame_b64(1),
                _make_textured_frame_b64(2),
            ],
        },
    )
    assert reg_res.status_code == 200
    emb_101 = reg_res.json()["embedding"]

    # Photo 0: single recognized student_101; Photo 1: multi-face (student_101 + unknown);
    # Photo 2: invalid base64 image handled per-photo without crashing batch
    class SequenceBatchDetector:
        def __init__(self):
            self.idx = 0

        def detect(self, rgb_frame):
            self.idx += 1
            f1 = DetectedFace(
                box=BoundingBox(x=30, y=30, width=120, height=120),
                detection_confidence=0.97,
                yaw_ratio=0.03,
                ear=0.30,
                nose_norm=(0.5, 0.5),
                left_eye_center=(110.0, 75.0),
                right_eye_center=(70.0, 75.0),
            )
            if self.idx == 1:
                return [f1]
            f2 = DetectedFace(
                box=BoundingBox(x=10, y=10, width=100, height=100),
                detection_confidence=0.95,
                yaw_ratio=0.02,
                ear=0.29,
                nose_norm=(0.25, 0.25),
                left_eye_center=(75.0, 45.0),
                right_eye_center=(45.0, 45.0),
            )
            return [f1, f2]

        def close(self):
            return None

    app.state.detector = SequenceBatchDetector()

    batch_res = client.post(
        "/api/v1/faces/recognize-batch",
        headers=headers,
        json={
            "photos": [
                _make_textured_frame_b64(11),
                _make_textured_frame_b64(12),
                "not-valid-base64!!!",
            ],
            "candidates": [{"student_id": "student_101", "embedding": emb_101}],
        },
    )
    assert batch_res.status_code == 200
    body = batch_res.json()
    assert body["photos_received"] == 3
    assert body["photos_processed"] == 2
    assert len(body["photo_summaries"]) == 3
    assert body["photo_summaries"][2]["error"] is not None

    photo_0_results = [r for r in body["results"] if r["photo_index"] == 0]
    photo_1_results = [r for r in body["results"] if r["photo_index"] == 1]
    assert len(photo_0_results) == 1
    assert photo_0_results[0]["status"] == "recognized"
    assert photo_0_results[0]["student_id"] == "student_101"
    assert len(photo_1_results) == 2
    assert {r["status"] for r in photo_1_results} == {"recognized", "unknown"}


def test_batch_classroom_flags_ambiguous_match(client: TestClient):
    headers = {"X-AI-Service-Key": "test-secret-key"}
    vec = np.zeros(512, dtype=np.float32)
    vec[0] = 1.0
    vec[1] = 0.2
    emb_a = l2_normalize(vec).tolist()

    vec_b = vec.copy()
    vec_b[2] = 0.03
    emb_b = l2_normalize(vec_b).tolist()

    batch_res = client.post(
        "/api/v1/faces/recognize-batch",
        headers=headers,
        json={
            "photos": [_make_textured_frame_b64(15)],
            "candidates": [
                {"student_id": "stu_a", "embedding": emb_a},
                {"student_id": "stu_b", "embedding": emb_b},
            ],
        },
    )
    assert batch_res.status_code == 200
    det = batch_res.json()["results"][0]
    assert det["status"] == "ambiguous"
    assert det["second_student_id"] == "stu_b"
