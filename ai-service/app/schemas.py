"""Pydantic request and response schemas for AttendAI FastAPI endpoints."""

from __future__ import annotations

from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    """Normalized or pixel bounding box for a detected face."""

    x: int
    y: int
    width: int
    height: int


class QualityReport(BaseModel):
    """Face image quality diagnostics."""

    passed: bool
    face_width: int
    face_height: int
    sharpness: float
    brightness: float
    yaw_ratio: float
    reasons: list[str] = Field(default_factory=list)


class LivenessReport(BaseModel):
    """Basic multi-frame liveness diagnostics."""

    passed: bool
    ear_delta: float
    motion_score: float
    reason: str


class RegistrationRequest(BaseModel):
    """Request to validate multi-frame face capture and produce a student embedding."""

    student_id: str = Field(..., min_length=1)
    consent_given: bool = Field(..., description="Explicit student biometric consent")
    frames: list[str] = Field(
        ...,
        min_length=2,
        max_length=10,
        description="Base64-encoded JPEG/PNG frames captured for enrollment",
    )
    require_liveness: bool = True


class RegistrationResponse(BaseModel):
    """Response containing validated centroid embedding (never persisted raw images)."""

    success: bool
    student_id: str
    frames_received: int
    frames_accepted: int
    embedding_dim: int
    embedding: list[float]
    quality_reports: list[QualityReport]
    liveness: LivenessReport


class CandidateEmbedding(BaseModel):
    """Registered student reference passed internally from Express backend."""

    student_id: str
    embedding: list[float]


class RecognitionRequest(BaseModel):
    """Request containing camera frame(s) and registered student embeddings."""

    frames: list[str] = Field(
        ...,
        min_length=1,
        max_length=5,
        description="Base64 frames (2-3 frames recommended for liveness verification)",
    )
    candidates: list[CandidateEmbedding] = Field(default_factory=list)
    threshold: float | None = Field(default=None, ge=0.0, le=1.0)
    require_liveness: bool | None = None


class RecognizedFaceResult(BaseModel):
    """Per-face recognition output."""

    box: BoundingBox
    status: str = Field(..., description="'recognized', 'unknown', or 'rejected'")
    student_id: str | None = None
    confidence: float = Field(..., ge=0.0, le=1.0)
    liveness_passed: bool
    quality_passed: bool
    reason: str | None = None


class RecognitionResponse(BaseModel):
    """Multi-face recognition response."""

    success: bool
    frame_width: int
    frame_height: int
    faces_detected: int
    liveness: LivenessReport
    threshold_used: float
    results: list[RecognizedFaceResult]


class BatchRecognitionRequest(BaseModel):
    """Multi-photo classroom recognition request."""

    photos: list[str] = Field(
        ...,
        min_length=1,
        max_length=12,
        description="Base64-encoded classroom photographs",
    )
    candidates: list[CandidateEmbedding] = Field(default_factory=list)
    threshold: float | None = Field(default=None, ge=0.0, le=1.0)


class BatchFaceResult(BaseModel):
    """Per-face detection and match result tagged with source photo index."""

    photo_index: int
    box: BoundingBox
    status: str = Field(
        ...,
        description="'recognized', 'ambiguous', 'unknown', or 'rejected'",
    )
    student_id: str | None = None
    confidence: float = Field(..., ge=0.0, le=1.0)
    second_student_id: str | None = None
    second_confidence: float | None = None
    quality_passed: bool
    reason: str | None = None


class BatchPhotoSummary(BaseModel):
    """Per-photo metadata and face count summary."""

    photo_index: int
    frame_width: int = 0
    frame_height: int = 0
    faces_detected: int = 0
    error: str | None = None


class BatchRecognitionResponse(BaseModel):
    """Aggregated response across all classroom photographs."""

    success: bool
    photos_received: int
    photos_processed: int
    threshold_used: float
    ambiguity_margin_used: float
    photo_summaries: list[BatchPhotoSummary]
    results: list[BatchFaceResult]
