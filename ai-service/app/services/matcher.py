"""NumPy vectorized cosine-similarity face embedding matcher."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

import numpy as np

from app.schemas import CandidateEmbedding


@dataclass
class MatchDecision:
    """Result of matching a probe embedding against registered candidates."""

    status: str  # "recognized" | "ambiguous" | "unknown"
    student_id: str | None
    confidence: float
    second_student_id: str | None = None
    second_confidence: float | None = None
    reason: str | None = None


def l2_normalize(vector: Sequence[float] | np.ndarray) -> np.ndarray:
    """L2-normalize a 1D embedding vector."""
    arr = np.asarray(vector, dtype=np.float32).reshape(-1)
    norm = float(np.linalg.norm(arr))
    if norm <= 1e-12:
        raise ValueError("Zero-norm embedding cannot be normalized")
    return arr / norm


def compute_centroid(embeddings: Sequence[Sequence[float] | np.ndarray]) -> np.ndarray:
    """Compute an L2-normalized centroid embedding from multiple face samples."""
    if not embeddings:
        raise ValueError("Cannot compute centroid from empty embeddings")
    normalized = np.stack([l2_normalize(e) for e in embeddings], axis=0)
    mean_vec = np.mean(normalized, axis=0)
    return l2_normalize(mean_vec)


def match_embedding(
    probe: Sequence[float] | np.ndarray,
    candidates: Sequence[CandidateEmbedding],
    threshold: float,
    ambiguity_margin: float,
) -> MatchDecision:
    """Compare probe against candidate embeddings using cosine similarity."""
    if not candidates:
        return MatchDecision(
            status="unknown",
            student_id=None,
            confidence=0.0,
            reason="No registered student embeddings in selected class",
        )

    probe_vec = l2_normalize(probe)

    valid_ids: list[str] = []
    valid_vecs: list[np.ndarray] = []
    for cand in candidates:
        if len(cand.embedding) != probe_vec.shape[0]:
            continue
        try:
            valid_vecs.append(l2_normalize(cand.embedding))
            valid_ids.append(cand.student_id)
        except ValueError:
            continue

    if not valid_vecs:
        return MatchDecision(
            status="unknown",
            student_id=None,
            confidence=0.0,
            reason="No compatible candidate embeddings",
        )

    matrix = np.stack(valid_vecs, axis=0)  # (N, D)
    similarities = matrix @ probe_vec  # Cosine similarity in [-1, 1]

    order = np.argsort(similarities)[::-1]
    best_idx = int(order[0])
    best_score = float(similarities[best_idx])
    best_id = valid_ids[best_idx]
    confidence = max(0.0, min(1.0, round(best_score, 4)))

    if best_score < threshold:
        return MatchDecision(
            status="unknown",
            student_id=None,
            confidence=confidence,
            reason=f"Similarity {best_score:.3f} below calibrated threshold {threshold:.3f}",
        )

    # Ambiguity check against highest-scoring DIFFERENT student
    for idx in order[1:]:
        other_id = valid_ids[int(idx)]
        if other_id != best_id:
            second_score = float(similarities[int(idx)])
            second_conf = max(0.0, min(1.0, round(second_score, 4)))
            if (best_score - second_score) < ambiguity_margin:
                return MatchDecision(
                    status="ambiguous",
                    student_id=best_id,
                    confidence=confidence,
                    second_student_id=other_id,
                    second_confidence=second_conf,
                    reason=(
                        f"Ambiguous match: margin {best_score - second_score:.3f} "
                        f"< {ambiguity_margin:.3f}"
                    ),
                )
            break

    return MatchDecision(
        status="recognized",
        student_id=best_id,
        confidence=confidence,
        reason=None,
    )
