"""Health and readiness endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.config import get_settings

router = APIRouter(tags=["Health"])


@router.get("/health", summary="Liveness probe")
def health_check() -> dict:
    """Return service status."""
    settings = get_settings()
    return {
        "success": True,
        "service": settings.service_name,
        "version": settings.version,
        "status": "ok",
    }


@router.get("/ready", summary="Readiness probe")
def readiness_check(request: Request) -> dict:
    """Confirm detector and FaceNet embedder models are loaded."""
    detector_ready = getattr(request.app.state, "detector", None) is not None
    embedder_ready = getattr(request.app.state, "embedder", None) is not None
    settings = get_settings()
    return {
        "success": detector_ready and embedder_ready,
        "detector_ready": detector_ready,
        "embedder_ready": embedder_ready,
        "match_threshold": settings.match_threshold,
        "require_liveness": settings.require_liveness,
    }
