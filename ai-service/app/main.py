"""FastAPI entry point for AttendAI Face Recognition AI Microservice."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager

os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib_cache")

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import health, recognition, registration
from app.services.detector import FaceDetector
from app.services.embedder import FaceEmbedder


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize MediaPipe detector and FaceNet model once on startup."""
    settings = get_settings()
    app.state.detector = FaceDetector()
    app.state.embedder = FaceEmbedder(pretrained=settings.facenet_pretrained)
    try:
        yield
    finally:
        detector = getattr(app.state, "detector", None)
        if detector is not None and hasattr(detector, "close"):
            detector.close()


settings = get_settings()

app = FastAPI(
    title=settings.service_name,
    version=settings.version,
    description=(
        "Internal Python AI microservice for AttendAI using MediaPipe face detection "
        "& landmarks, FaceNet (InceptionResnetV1) embeddings, liveness verification, "
        "and NumPy cosine-similarity matching."
    ),
    lifespan=lifespan,
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Return structured JSON for unexpected internal errors."""
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "detail": "Internal AI service error",
        },
    )


app.include_router(health.router)
app.include_router(registration.router)
app.include_router(recognition.router)
