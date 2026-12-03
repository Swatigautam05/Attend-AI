"""Face image quality validation (size, sharpness, brightness, and pose symmetry)."""

from __future__ import annotations

import cv2
import numpy as np

from app.config import Settings
from app.schemas import BoundingBox, QualityReport


def assess_face_quality(
    rgb_frame: np.ndarray,
    box: BoundingBox,
    yaw_ratio: float,
    settings: Settings,
) -> QualityReport:
    """Validate that a detected face crop meets quality standards for embedding."""
    h, w = rgb_frame.shape[:2]
    x1 = max(0, box.x)
    y1 = max(0, box.y)
    x2 = min(w, box.x + box.width)
    y2 = min(h, box.y + box.height)

    face_w = max(0, x2 - x1)
    face_h = max(0, y2 - y1)

    reasons: list[str] = []
    if face_w < settings.min_face_size_px or face_h < settings.min_face_size_px:
        reasons.append(
            f"Face too small ({face_w}x{face_h}px; min {settings.min_face_size_px}px)"
        )

    if face_w == 0 or face_h == 0:
        return QualityReport(
            passed=False,
            face_width=face_w,
            face_height=face_h,
            sharpness=0.0,
            brightness=0.0,
            yaw_ratio=float(yaw_ratio),
            reasons=["Empty face bounding box"],
        )

    crop = rgb_frame[y1:y2, x1:x2]
    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)

    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))

    if sharpness < settings.min_sharpness:
        reasons.append(
            f"Image too blurry (sharpness {sharpness:.1f} < {settings.min_sharpness:.1f})"
        )

    if brightness < settings.min_brightness:
        reasons.append(
            f"Face too dark (brightness {brightness:.1f} < {settings.min_brightness:.1f})"
        )
    elif brightness > settings.max_brightness:
        reasons.append(
            f"Face overexposed (brightness {brightness:.1f} > {settings.max_brightness:.1f})"
        )

    if abs(yaw_ratio) > settings.max_yaw_ratio:
        reasons.append(
            f"Face not frontal enough (yaw ratio {abs(yaw_ratio):.2f} > {settings.max_yaw_ratio:.2f})"
        )

    return QualityReport(
        passed=len(reasons) == 0,
        face_width=face_w,
        face_height=face_h,
        sharpness=round(sharpness, 2),
        brightness=round(brightness, 2),
        yaw_ratio=round(float(yaw_ratio), 3),
        reasons=reasons,
    )
