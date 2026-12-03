"""Unit tests for quality checks, liveness verification, encryption, and NumPy matcher."""

from __future__ import annotations

import base64

import cv2
import numpy as np

from app.config import Settings
from app.schemas import BoundingBox, CandidateEmbedding
from app.security import decrypt_embedding, encrypt_embedding
from app.services.image_utils import decode_base64_image
from app.services.liveness import FrameLivenessSample, evaluate_liveness
from app.services.matcher import compute_centroid, l2_normalize, match_embedding
from app.services.quality import assess_face_quality


def _encode_png_b64(rgb: np.ndarray) -> str:
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".png", bgr)
    assert ok
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def test_decode_base64_image_roundtrip():
    img = np.full((120, 140, 3), 128, dtype=np.uint8)
    b64 = _encode_png_b64(img)
    decoded, digest = decode_base64_image(b64)
    assert decoded.shape == (120, 140, 3)
    assert len(digest) == 64


def test_quality_rejects_blurry_and_small_faces():
    settings = Settings()
    frame = np.full((240, 240, 3), 130, dtype=np.uint8)
    small_box = BoundingBox(x=10, y=10, width=40, height=40)
    report = assess_face_quality(frame, small_box, yaw_ratio=0.0, settings=settings)
    assert not report.passed
    assert any("too small" in r for r in report.reasons)
    assert any("too blurry" in r for r in report.reasons)


def test_quality_accepts_sharp_well_lit_frontal_face():
    settings = Settings(min_sharpness=20.0)
    rng = np.random.default_rng(7)
    frame = rng.integers(70, 190, size=(240, 240, 3), dtype=np.uint8)
    box = BoundingBox(x=40, y=40, width=140, height=140)
    report = assess_face_quality(frame, box, yaw_ratio=0.05, settings=settings)
    assert report.passed
    assert report.reasons == []


def test_liveness_rejects_duplicate_static_frames():
    settings = Settings()
    samples = [
        FrameLivenessSample(frame_hash="same_hash", ear=0.30, nose_norm=(0.5, 0.5)),
        FrameLivenessSample(frame_hash="same_hash", ear=0.22, nose_norm=(0.55, 0.5)),
    ]
    res = evaluate_liveness(samples, settings, require_liveness=True)
    assert not res.passed
    assert "Identical static frames" in res.reason


def test_liveness_accepts_blink_or_motion():
    settings = Settings()
    blink_samples = [
        FrameLivenessSample(frame_hash="h1", ear=0.31, nose_norm=(0.50, 0.50)),
        FrameLivenessSample(frame_hash="h2", ear=0.21, nose_norm=(0.50, 0.50)),
    ]
    res = evaluate_liveness(blink_samples, settings, require_liveness=True)
    assert res.passed

    still_samples = [
        FrameLivenessSample(frame_hash="h1", ear=0.30, nose_norm=(0.50, 0.50)),
        FrameLivenessSample(frame_hash="h2", ear=0.30, nose_norm=(0.501, 0.50)),
    ]
    res_fail = evaluate_liveness(still_samples, settings, require_liveness=True)
    assert not res_fail.passed


def test_matcher_recognizes_and_rejects_unknown_and_ambiguous():
    rng = np.random.default_rng(123)
    v1 = l2_normalize(rng.normal(size=512))
    v2 = l2_normalize(rng.normal(size=512))
    probe_v1 = l2_normalize(v1 + rng.normal(scale=0.01, size=512))
    unknown_v = l2_normalize(rng.normal(size=512))

    candidates = [
        CandidateEmbedding(student_id="stu_1", embedding=v1.tolist()),
        CandidateEmbedding(student_id="stu_2", embedding=v2.tolist()),
    ]

    hit = match_embedding(probe_v1, candidates, threshold=0.65, ambiguity_margin=0.06)
    assert hit.status == "recognized"
    assert hit.student_id == "stu_1"
    assert hit.confidence >= 0.85

    miss = match_embedding(unknown_v, candidates, threshold=0.65, ambiguity_margin=0.06)
    assert miss.status == "unknown"
    assert miss.student_id is None

    # Ambiguous pair: two different students with near-identical embeddings
    amb_candidates = [
        CandidateEmbedding(student_id="stu_a", embedding=v1.tolist()),
        CandidateEmbedding(
            student_id="stu_b",
            embedding=l2_normalize(v1 + 0.01 * v2).tolist(),
        ),
    ]
    amb = match_embedding(v1, amb_candidates, threshold=0.65, ambiguity_margin=0.06)
    assert amb.status == "ambiguous"
    assert amb.second_student_id == "stu_b"
    assert "Ambiguous" in (amb.reason or "")


def test_centroid_and_encryption_roundtrip(monkeypatch):
    monkeypatch.setenv("BIOMETRIC_ENCRYPTION_KEY", "unit-test-secret-passphrase-32bytes")
    from app.config import get_settings

    get_settings.cache_clear()
    vec_a = l2_normalize(np.ones(512, dtype=np.float32))
    vec_b = l2_normalize(np.ones(512, dtype=np.float32) * 2.0)
    centroid = compute_centroid([vec_a, vec_b])
    assert abs(np.linalg.norm(centroid) - 1.0) < 1e-5

    token = encrypt_embedding(centroid.tolist())
    restored = decrypt_embedding(token)
    assert np.allclose(centroid, restored, atol=1e-6)
    get_settings.cache_clear()


def test_real_mediapipe_detector_and_facenet_embedder_smoke():
    """Verify real MediaPipe Tasks and FaceNet InceptionResnetV1 run end-to-end."""
    from app.services.detector import FaceDetector
    from app.services.embedder import FaceEmbedder

    detector = FaceDetector()
    embedder = FaceEmbedder(pretrained="vggface2")
    try:
        frame = np.full((240, 240, 3), 120, dtype=np.uint8)
        detections = detector.detect(frame)
        assert isinstance(detections, list)

        box = BoundingBox(x=40, y=40, width=120, height=120)
        vec = embedder.embed(frame, box, left_eye=(120.0, 80.0), right_eye=(80.0, 80.0))
        assert vec.shape == (512,)
        assert abs(float(np.linalg.norm(vec)) - 1.0) < 1e-4
    finally:
        detector.close()
