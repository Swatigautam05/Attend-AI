"""Student face registration validation & embedding generation endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.config import get_settings
from app.schemas import QualityReport, RegistrationRequest, RegistrationResponse
from app.security import verify_service_key
from app.services.image_utils import decode_base64_image
from app.services.liveness import FrameLivenessSample, evaluate_liveness
from app.services.matcher import compute_centroid
from app.services.quality import assess_face_quality

router = APIRouter(prefix="/api/v1/faces", tags=["Face Registration"])


@router.post(
    "/validate-and-embed",
    response_model=RegistrationResponse,
    dependencies=[Depends(verify_service_key)],
    summary="Validate multi-frame face capture with consent and extract embedding",
)
def validate_and_embed_student_face(
    payload: RegistrationRequest,
    request: Request,
) -> RegistrationResponse:
    """Validate consent, face quality, and liveness across frames; return centroid embedding."""
    if not payload.consent_given:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit student consent is required before biometric enrollment",
        )

    settings = get_settings()
    detector = getattr(request.app.state, "detector", None)
    embedder = getattr(request.app.state, "embedder", None)
    if detector is None or embedder is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Face recognition models are not initialized",
        )

    quality_reports: list[QualityReport] = []
    liveness_samples: list[FrameLivenessSample] = []
    accepted_embeddings = []

    for idx, frame_b64 in enumerate(payload.frames):
        try:
            rgb, frame_hash = decode_base64_image(frame_b64)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Frame {idx + 1}: {exc}",
            ) from exc

        faces = detector.detect(rgb)
        if len(faces) == 0:
            quality_reports.append(
                QualityReport(
                    passed=False,
                    face_width=0,
                    face_height=0,
                    sharpness=0.0,
                    brightness=0.0,
                    yaw_ratio=0.0,
                    reasons=["No face detected in frame"],
                )
            )
            continue

        if len(faces) > 1:
            quality_reports.append(
                QualityReport(
                    passed=False,
                    face_width=faces[0].box.width,
                    face_height=faces[0].box.height,
                    sharpness=0.0,
                    brightness=0.0,
                    yaw_ratio=faces[0].yaw_ratio,
                    reasons=[
                        f"Multiple faces detected ({len(faces)}); registration requires a single face"
                    ],
                )
            )
            continue

        face = faces[0]
        liveness_samples.append(
            FrameLivenessSample(
                frame_hash=frame_hash,
                ear=face.ear,
                nose_norm=face.nose_norm,
            )
        )

        q_report = assess_face_quality(rgb, face.box, face.yaw_ratio, settings)
        quality_reports.append(q_report)

        if q_report.passed:
            vec = embedder.embed(
                rgb,
                face.box,
                left_eye=face.left_eye_center,
                right_eye=face.right_eye_center,
            )
            accepted_embeddings.append(vec)

    enforce_liveness = settings.require_liveness and payload.require_liveness
    liveness_report = evaluate_liveness(
        liveness_samples,
        settings=settings,
        require_liveness=enforce_liveness,
    )

    if len(accepted_embeddings) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "message": (
                    f"Only {len(accepted_embeddings)} frame(s) passed quality checks; "
                    "at least 2 clear single-face frames are required"
                ),
                "quality_reports": [r.model_dump() for r in quality_reports],
                "liveness": liveness_report.model_dump(),
            },
        )

    if not liveness_report.passed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "message": f"Liveness verification failed: {liveness_report.reason}",
                "quality_reports": [r.model_dump() for r in quality_reports],
                "liveness": liveness_report.model_dump(),
            },
        )

    centroid = compute_centroid(accepted_embeddings)

    return RegistrationResponse(
        success=True,
        student_id=payload.student_id,
        frames_received=len(payload.frames),
        frames_accepted=len(accepted_embeddings),
        embedding_dim=int(centroid.shape[0]),
        embedding=[float(x) for x in centroid],
        quality_reports=quality_reports,
        liveness=liveness_report,
    )
