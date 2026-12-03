"""MediaPipe Tasks face detector and 478-point face landmarker wrapper."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib_cache")

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision

from app.schemas import BoundingBox
from app.services.liveness import compute_ear

LEFT_EYE_INDICES = [33, 160, 158, 133, 153, 144]
RIGHT_EYE_INDICES = [362, 385, 387, 263, 373, 380]
NOSE_TIP_INDEX = 1


@dataclass
class DetectedFace:
    """Detected face bounding box along with landmark-derived geometry."""

    box: BoundingBox
    detection_confidence: float
    yaw_ratio: float
    ear: float | None
    nose_norm: tuple[float, float] | None
    left_eye_center: tuple[float, float] | None
    right_eye_center: tuple[float, float] | None


class FaceDetector:
    """Detects multiple faces and extracts landmarks via MediaPipe Tasks."""

    def __init__(self, models_dir: Path | None = None, max_faces: int = 15) -> None:
        root = Path(__file__).resolve().parent.parent.parent
        model_root = models_dir or (root / "models")
        det_model = model_root / "blaze_face_short_range.tflite"
        lm_model = model_root / "face_landmarker.task"

        if not det_model.exists():
            raise FileNotFoundError(
                f"Missing MediaPipe face detector model at {det_model}"
            )
        if not lm_model.exists():
            raise FileNotFoundError(
                f"Missing MediaPipe face landmarker model at {lm_model}"
            )

        det_options = vision.FaceDetectorOptions(
            base_options=BaseOptions(model_asset_path=str(det_model)),
            min_detection_confidence=0.55,
        )
        self._detector = vision.FaceDetector.create_from_options(det_options)

        lm_options = vision.FaceLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(lm_model)),
            num_faces=max_faces,
            min_face_detection_confidence=0.5,
            min_face_presence_confidence=0.5,
        )
        self._landmarker = vision.FaceLandmarker.create_from_options(lm_options)

    def detect(self, rgb_frame: np.ndarray) -> list[DetectedFace]:
        """Detect all faces in an RGB frame and attach landmarks/EAR/pose."""
        if rgb_frame.ndim != 3 or rgb_frame.shape[2] != 3:
            raise ValueError("Expected RGB image with shape (H, W, 3)")

        h, w = rgb_frame.shape[:2]
        contiguous = np.ascontiguousarray(rgb_frame, dtype=np.uint8)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=contiguous)

        det_result = self._detector.detect(mp_image)
        lm_result = self._landmarker.detect(mp_image)

        landmark_sets = []
        for lm_list in lm_result.face_landmarks or []:
            pts = np.array([[p.x * w, p.y * h] for p in lm_list], dtype=np.float32)
            norm_pts = np.array([[p.x, p.y] for p in lm_list], dtype=np.float32)
            cx = float(np.mean(pts[:, 0]))
            cy = float(np.mean(pts[:, 1]))
            landmark_sets.append((pts, norm_pts, cx, cy))

        faces: list[DetectedFace] = []
        for det in det_result.detections or []:
            bbox = det.bounding_box
            x = max(0, int(bbox.origin_x))
            y = max(0, int(bbox.origin_y))
            bw = max(0, min(w - x, int(bbox.width)))
            bh = max(0, min(h - y, int(bbox.height)))
            if bw == 0 or bh == 0:
                continue

            score = float(det.categories[0].score) if det.categories else 0.0
            box = BoundingBox(x=x, y=y, width=bw, height=bh)

            # Fallback yaw estimate from BlazeFace keypoints (right_eye=0, left_eye=1, nose=2)
            yaw_ratio = 0.0
            left_eye_c: tuple[float, float] | None = None
            right_eye_c: tuple[float, float] | None = None
            if det.keypoints and len(det.keypoints) >= 3:
                re_x, re_y = det.keypoints[0].x * w, det.keypoints[0].y * h
                le_x, le_y = det.keypoints[1].x * w, det.keypoints[1].y * h
                n_x = det.keypoints[2].x * w
                eye_mid_x = (re_x + le_x) / 2.0
                inter_eye = max(abs(le_x - re_x), 1.0)
                yaw_ratio = (n_x - eye_mid_x) / inter_eye
                right_eye_c = (float(re_x), float(re_y))
                left_eye_c = (float(le_x), float(le_y))

            # Match closest FaceLandmarker mesh whose centroid falls in/near this box
            ear: float | None = None
            nose_norm: tuple[float, float] | None = None
            box_cx = x + bw / 2.0
            box_cy = y + bh / 2.0
            best_lm = None
            best_dist = float("inf")
            for pts, norm_pts, lx, ly in landmark_sets:
                if (x - bw * 0.25) <= lx <= (x + bw * 1.25) and (
                    y - bh * 0.25
                ) <= ly <= (y + bh * 1.25):
                    dist = (lx - box_cx) ** 2 + (ly - box_cy) ** 2
                    if dist < best_dist:
                        best_dist = dist
                        best_lm = (pts, norm_pts)

            if best_lm is not None:
                pts, norm_pts = best_lm
                if pts.shape[0] > max(RIGHT_EYE_INDICES + LEFT_EYE_INDICES):
                    left_ear = compute_ear(pts[LEFT_EYE_INDICES])
                    right_ear = compute_ear(pts[RIGHT_EYE_INDICES])
                    ear = float((left_ear + right_ear) / 2.0)

                    le_center = np.mean(pts[LEFT_EYE_INDICES], axis=0)
                    re_center = np.mean(pts[RIGHT_EYE_INDICES], axis=0)
                    left_eye_c = (float(le_center[0]), float(le_center[1]))
                    right_eye_c = (float(re_center[0]), float(re_center[1]))

                    nose_pt = norm_pts[NOSE_TIP_INDEX]
                    nose_norm = (float(nose_pt[0]), float(nose_pt[1]))

                    inter_eye = max(abs(le_center[0] - re_center[0]), 1.0)
                    eye_mid_x = (le_center[0] + re_center[0]) / 2.0
                    yaw_ratio = float((pts[NOSE_TIP_INDEX][0] - eye_mid_x) / inter_eye)

            faces.append(
                DetectedFace(
                    box=box,
                    detection_confidence=score,
                    yaw_ratio=yaw_ratio,
                    ear=ear,
                    nose_norm=nose_norm,
                    left_eye_center=left_eye_c,
                    right_eye_center=right_eye_c,
                )
            )

        return faces

    def close(self) -> None:
        """Release MediaPipe native resources."""
        self._detector.close()
        self._landmarker.close()
