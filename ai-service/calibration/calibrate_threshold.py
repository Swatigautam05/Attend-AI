"""Threshold calibration utility using genuine & impostor face validation pairs.

Usage:
    python calibration/calibrate_threshold.py --dataset /path/to/val_faces --output calibration/sample_config.json

Expected validation dataset folder layout:
    val_faces/
      student_001/
        img1.jpg
        img2.jpg
      student_002/
        img1.jpg
        img2.jpg

If --dataset is omitted, runs a synthetic benchmark on unit-normalized vectors
to demonstrate ROC / FAR / FRR threshold selection.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


def evaluate_thresholds(
    genuine_scores: np.ndarray,
    impostor_scores: np.ndarray,
    step: float = 0.01,
) -> dict:
    """Sweep thresholds in [0.30, 0.95] and find optimal EER / F1 operating point."""
    thresholds = np.arange(0.30, 0.96, step)
    best = None
    sweep = []

    for th in thresholds:
        far = float(np.mean(impostor_scores >= th))  # False Acceptance Rate
        frr = float(np.mean(genuine_scores < th))    # False Rejection Rate
        tar = 1.0 - frr

        tp = float(np.sum(genuine_scores >= th))
        fp = float(np.sum(impostor_scores >= th))
        fn = float(np.sum(genuine_scores < th))
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (
            2 * precision * recall / (precision + recall)
            if (precision + recall) > 0
            else 0.0
        )
        eer_gap = abs(far - frr)

        entry = {
            "threshold": round(float(th), 3),
            "far": round(far, 4),
            "frr": round(frr, 4),
            "tar": round(tar, 4),
            "f1": round(f1, 4),
        }
        sweep.append(entry)

        # Prefer high F1 while keeping FAR low (<= 1% if achievable)
        score_tuple = (1 if far <= 0.01 else 0, f1, -eer_gap)
        if best is None or score_tuple > best[0]:
            best = (score_tuple, entry)

    assert best is not None
    return {
        "recommended_threshold": best[1]["threshold"],
        "metrics_at_threshold": best[1],
        "genuine_count": int(len(genuine_scores)),
        "impostor_count": int(len(impostor_scores)),
        "sweep_sample": sweep[::5],
    }


def extract_scores_from_dataset(dataset_dir: Path) -> tuple[np.ndarray, np.ndarray]:
    """Compute genuine and impostor cosine similarities from a labeled folder."""
    from app.services.detector import FaceDetector
    from app.services.embedder import FaceEmbedder
    from app.services.matcher import l2_normalize

    detector = FaceDetector()
    embedder = FaceEmbedder()

    embeddings_by_person: dict[str, list[np.ndarray]] = {}
    for person_dir in sorted(dataset_dir.iterdir()):
        if not person_dir.is_dir():
            continue
        person_vecs: list[np.ndarray] = []
        for img_path in sorted(person_dir.iterdir()):
            if img_path.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
                continue
            bgr = cv2.imread(str(img_path))
            if bgr is None:
                continue
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            faces = detector.detect(rgb)
            if len(faces) != 1:
                continue
            vec = l2_normalize(embedder.embed(rgb, faces[0].box, faces[0].landmarks))
            person_vecs.append(vec)
        if len(person_vecs) >= 2:
            embeddings_by_person[person_dir.name] = person_vecs

    genuine: list[float] = []
    impostor: list[float] = []
    people = list(embeddings_by_person.keys())

    for i, p1 in enumerate(people):
        vecs1 = embeddings_by_person[p1]
        for a in range(len(vecs1)):
            for b in range(a + 1, len(vecs1)):
                genuine.append(float(np.dot(vecs1[a], vecs1[b])))
        for p2 in people[i + 1 :]:
            for v1 in vecs1:
                for v2 in embeddings_by_person[p2]:
                    impostor.append(float(np.dot(v1, v2)))

    if not genuine or not impostor:
        raise ValueError(
            "Validation dataset needs at least 2 people with >=2 clear face images each."
        )
    return np.array(genuine, dtype=np.float32), np.array(impostor, dtype=np.float32)


def main() -> None:
    parser = argparse.ArgumentParser(description="Calibrate FaceNet cosine threshold")
    parser.add_argument("--dataset", type=str, default=None, help="Path to validation dataset")
    parser.add_argument(
        "--output",
        type=str,
        default="calibration/sample_config.json",
        help="Output JSON config path",
    )
    args = parser.parse_args()

    if args.dataset:
        genuine, impostor = extract_scores_from_dataset(Path(args.dataset))
        mode = "dataset"
    else:
        rng = np.random.default_rng(42)
        genuine = np.clip(rng.normal(loc=0.78, scale=0.07, size=500), 0.0, 1.0)
        impostor = np.clip(rng.normal(loc=0.22, scale=0.11, size=2000), -0.3, 1.0)
        mode = "synthetic-demo"

    result = evaluate_thresholds(genuine, impostor)
    output_payload = {
        "model": "FaceNet-InceptionResnetV1-VGGFace2",
        "metric": "cosine_similarity",
        "calibration_mode": mode,
        "recommended_threshold": result["recommended_threshold"],
        "ambiguity_margin": 0.06,
        "metrics_at_threshold": result["metrics_at_threshold"],
        "genuine_pairs": result["genuine_count"],
        "impostor_pairs": result["impostor_count"],
    }

    out_path = Path(args.output)
    if not out_path.is_absolute():
        out_path = ROOT_DIR / out_path
    out_path.write_text(json.dumps(output_payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(output_payload, indent=2))


if __name__ == "__main__":
    main()
