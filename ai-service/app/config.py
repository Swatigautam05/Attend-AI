"""Application settings loaded from environment variables and calibration config."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for the AttendAI face recognition microservice."""

    service_name: str = "AttendAI Face Recognition AI Service"
    version: str = "1.0.0"

    # Internal service-to-service secret shared with Express backend
    ai_service_key: str = "change-this-internal-service-key"
    biometric_encryption_key: str = ""

    # Recognition and calibration thresholds
    match_threshold: float = 0.65
    ambiguity_margin: float = 0.06
    facenet_pretrained: str = "vggface2"
    calibration_file: str = "calibration/sample_config.json"

    # Face quality gates
    min_face_size_px: int = 80
    min_sharpness: float = 45.0
    min_brightness: float = 40.0
    max_brightness: float = 225.0
    max_yaw_ratio: float = 0.35

    # Basic liveness gates
    require_liveness: bool = True
    liveness_ear_delta_threshold: float = 0.03
    liveness_motion_threshold: float = 0.012

    # Server
    host: str = "0.0.0.0"
    port: int = 8000

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def apply_calibrated_threshold(self) -> None:
        """Load calibrated threshold if calibration JSON exists and env didn't override."""
        cal_path = Path(self.calibration_file)
        if not cal_path.is_absolute():
            cal_path = Path(__file__).resolve().parent.parent / cal_path
        if cal_path.exists():
            try:
                data = json.loads(cal_path.read_text(encoding="utf-8"))
                if "recommended_threshold" in data:
                    self.match_threshold = float(data["recommended_threshold"])
                if "ambiguity_margin" in data:
                    self.ambiguity_margin = float(data["ambiguity_margin"])
            except Exception:
                # Keep defaults if calibration file is malformed
                pass


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    settings = Settings()
    settings.apply_calibrated_threshold()
    return settings
