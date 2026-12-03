"""Multi-face camera and multi-photo classroom recognition endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.config import Settings, get_settings
from app.schemas import (
    BatchFaceResult,
    BatchPhotoSummary,
    BatchRecognitionRequest,
    BatchRecognitionResponse,
    CandidateEmbedding,
    RecognitionRequest,
    RecognitionResponse,
    RecognizedFaceResult,
)
from app.security import verify_service_key
from app.services.detector import DetectedFace
from app.services.image_utils import decode_base64_image
from app.services.liveness import FrameLivenessSample, evaluate_liveness
from app.services.matcher import MatchDecision, match_embedding
from app.services.quality import assess_face_quality

router = APIRouter(prefix="/api/v1/faces", tags=["Face Recognition"])


def _get_models(request: Request):
    detector = getattr(request.app.state, "detector", None)
    embedder = getattr(request.app.state, "embedder", None)
    if detector is None or embedder is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Face recognition models are not initialized",
        )
    return detector, embedder


def _evaluate_face_against_candidates(
    rgb,
    face: DetectedFace,
    candidates: list[CandidateEmbedding],
    threshold: float,
    settings: Settings,
    embedder,
) -> tuple[bool, MatchDecision | None, str | None]:
    """Run shared quality check, FaceNet embedding, and NumPy matching for one face."""
    q_report = assess_face_quality(rgb, face.box, face.yaw_ratio, settings)
    if not q_report.passed:
        return False, None, "; ".join(q_report.reasons)

    probe_vec = embedder.embed(
        rgb,
        face.box,
        left_eye=face.left_eye_center,
        right_eye=face.right_eye_center,
    )
    decision = match_embedding(
        probe=probe_vec,
        candidates=candidates,
        threshold=threshold,
        ambiguity_margin=settings.ambiguity_margin,
    )
    return True, decision, decision.reason


@router.post(
    "/recognize",
    response_model=RecognitionResponse,
    dependencies=[Depends(verify_service_key)],
    summary="Detect multiple faces, verify liveness, and match against candidates",
)
def recognize_faces(
    payload: RecognitionRequest,
    request: Request,
) -> RecognitionResponse:
    """Process live camera burst frames and return matched student IDs and boxes."""
    settings = get_settings()
    detector, embedder = _get_models(request)

    decoded_frames = []
    for idx, frame_b64 in enumerate(payload.frames):
        try:
            rgb, frame_hash = decode_base64_image(frame_b64)
            decoded_frames.append((rgb, frame_hash))
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Frame {idx + 1}: {exc}",
            ) from exc

    liveness_samples: list[FrameLivenessSample] = []
    frame_detections = []
    for rgb, frame_hash in decoded_frames:
        faces = detector.detect(rgb)
        frame_detections.append((rgb, faces))
        if faces:
            largest = max(faces, key=lambda f: f.box.width * f.box.height)
            liveness_samples.append(
                FrameLivenessSample(
                    frame_hash=frame_hash,
                    ear=largest.ear,
                    nose_norm=largest.nose_norm,
                )
            )

    primary_rgb, primary_faces = frame_detections[-1]
    frame_h, frame_w = primary_rgb.shape[:2]

    enforce_liveness = (
        payload.require_liveness
        if payload.require_liveness is not None
        else settings.require_liveness
    )
    liveness_report = evaluate_liveness(
        liveness_samples,
        settings=settings,
        require_liveness=enforce_liveness,
    )

    threshold = (
        payload.threshold if payload.threshold is not None else settings.match_threshold
    )

    results: list[RecognizedFaceResult] = []
    for face in primary_faces:
        if not liveness_report.passed:
            q_report = assess_face_quality(
                primary_rgb, face.box, face.yaw_ratio, settings
            )
            results.append(
                RecognizedFaceResult(
                    box=face.box,
                    status="rejected",
                    student_id=None,
                    confidence=0.0,
                    liveness_passed=False,
                    quality_passed=q_report.passed,
                    reason=liveness_report.reason,
                )
            )
            continue

        quality_ok, decision, reason = _evaluate_face_against_candidates(
            primary_rgb, face, payload.candidates, threshold, settings, embedder
        )
        if not quality_ok or decision is None:
            results.append(
                RecognizedFaceResult(
                    box=face.box,
                    status="rejected",
                    student_id=None,
                    confidence=0.0,
                    liveness_passed=True,
                    quality_passed=False,
                    reason=reason,
                )
            )
            continue

        results.append(
            RecognizedFaceResult(
                box=face.box,
                status=decision.status,
                student_id=decision.student_id,
                confidence=decision.confidence,
                liveness_passed=True,
                quality_passed=True,
                reason=decision.reason,
            )
        )

    return RecognitionResponse(
        success=True,
        frame_width=frame_w,
        frame_height=frame_h,
        faces_detected=len(primary_faces),
        liveness=liveness_report,
        threshold_used=threshold,
        results=results,
    )


@router.post(
    "/recognize-batch",
    response_model=BatchRecognitionResponse,
    dependencies=[Depends(verify_service_key)],
    summary="Detect and match all faces across multiple classroom photographs",
)
def recognize_classroom_batch(
    payload: BatchRecognitionRequest,
    request: Request,
) -> BatchRecognitionResponse:
    """Process multiple classroom photographs in-memory and return per-face matches."""
    settings = get_settings()
    detector, embedder = _get_models(request)

    threshold = (
        payload.threshold if payload.threshold is not None else settings.match_threshold
    )

    photo_summaries: list[BatchPhotoSummary] = []
    results: list[BatchFaceResult] = []
    photos_processed = 0

    for photo_index, photo_b64 in enumerate(payload.photos):
        try:
            rgb, _ = decode_base64_image(photo_b64)
        except ValueError as exc:
            photo_summaries.append(
                BatchPhotoSummary(
                    photo_index=photo_index,
                    error=str(exc),
                )
            )
            continue

        photos_processed += 1
        frame_h, frame_w = rgb.shape[:2]
        faces = detector.detect(rgb)

        photo_summaries.append(
            BatchPhotoSummary(
                photo_index=photo_index,
                frame_width=frame_w,
                frame_height=frame_h,
                faces_detected=len(faces),
            )
        )

        for face in faces:
            quality_ok, decision, reason = _evaluate_face_against_candidates(
                rgb, face, payload.candidates, threshold, settings, embedder
            )
            if not quality_ok or decision is None:
                results.append(
                    BatchFaceResult(
                        photo_index=photo_index,
                        box=face.box,
                        status="rejected",
                        student_id=None,
                        confidence=0.0,
                        quality_passed=False,
                        reason=reason,
                    )
                )
                continue

            results.append(
                BatchFaceResult(
                    photo_index=photo_index,
                    box=face.box,
                    status=decision.status,
                    student_id=decision.student_id,
                    confidence=decision.confidence,
                    second_student_id=decision.second_student_id,
                    second_confidence=decision.second_confidence,
                    quality_passed=True,
                    reason=decision.reason,
                )
            )

    if photos_processed == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All submitted images were invalid or unreadable",
        )

    return BatchRecognitionResponse(
        success=True,
        photos_received=len(payload.photos),
        photos_processed=photos_processed,
        threshold_used=threshold,
        ambiguity_margin_used=settings.ambiguity_margin,
        photo_summaries=photo_summaries,
        results=results,
    )
