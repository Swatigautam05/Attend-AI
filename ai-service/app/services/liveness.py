"""Basic multi-frame liveness verification using landmarks and frame variation."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.config import Settings
from app.schemas import LivenessReport


@dataclass
class FrameLivenessSample:
    """Landmark-derived biometric liveness signals from a single frame."""

    frame_hash: str
    ear: float | None
    nose_norm: tuple[float, float] | None


def compute_ear(eye_points: np.ndarray) -> float:
    """Compute Eye Aspect Ratio (EAR) from 6 eye contour points (N, 2)."""
    if eye_points.shape[0] < 6:
        return 0.0
    v1 = float(np.linalg.norm(eye_points[1] - eye_points[5]))
    v2 = float(np.linalg.norm(eye_points[2] - eye_points[4]))
    h = float(np.linalg.norm(eye_points[0] - eye_points[3]))
    if h <= 1e-6:
        return 0.0
    return (v1 + v2) / (2.0 * h)


def evaluate_liveness(
    samples: list[FrameLivenessSample],
    settings: Settings,
    require_liveness: bool,
) -> LivenessReport:
    """Verify multi-frame liveness via blink/aperture delta or micro head motion."""
    if not require_liveness:
        return LivenessReport(
            passed=True,
            ear_delta=0.0,
            motion_score=0.0,
            reason="Liveness check bypassed by configuration",
        )

    if len(samples) < 2:
        return LivenessReport(
            passed=False,
            ear_delta=0.0,
            motion_score=0.0,
            reason="At least 2 frames are required for liveness verification",
        )

    unique_hashes = {s.frame_hash for s in samples}
    if len(unique_hashes) < 2:
        return LivenessReport(
            passed=False,
            ear_delta=0.0,
            motion_score=0.0,
            reason="Identical static frames detected; liveness challenge failed",
        )

    ears = [s.ear for s in samples if s.ear is not None]
    ear_delta = float(max(ears) - min(ears)) if len(ears) >= 2 else 0.0

    noses = [np.array(s.nose_norm, dtype=np.float32) for s in samples if s.nose_norm is not None]
    motion_score = 0.0
    if len(noses) >= 2:
        dists = [
            float(np.linalg.norm(noses[i] - noses[j]))
            for i in range(len(noses))
            for j in range(i + 1, len(noses))
        ]
        motion_score = max(dists) if dists else 0.0

    blink_ok = ear_delta >= settings.liveness_ear_delta_threshold
    motion_ok = motion_score >= settings.liveness_motion_threshold

    if blink_ok or motion_ok:
        reasons = []
        if blink_ok:
            reasons.append(f"eye aperture variation ({ear_delta:.3f})")
        if motion_ok:
            reasons.append(f"natural head motion ({motion_score:.3f})")
        return LivenessReport(
            passed=True,
            ear_delta=round(ear_delta, 4),
            motion_score=round(motion_score, 4),
            reason="Liveness verified via " + " and ".join(reasons),
        )

    return LivenessReport(
        passed=False,
        ear_delta=round(ear_delta, 4),
        motion_score=round(motion_score, 4),
        reason=(
            "No natural blink or head motion detected across frames "
            "(possible static photo)"
        ),
    )
