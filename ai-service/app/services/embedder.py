"""Pretrained FaceNet (InceptionResnetV1) facial embedding extractor."""

from __future__ import annotations

import os
from pathlib import Path

import cv2
import numpy as np
import torch
from facenet_pytorch import InceptionResnetV1

from app.schemas import BoundingBox
from app.services.matcher import l2_normalize


class FaceEmbedder:
    """Generates 512-dimensional L2-normalized FaceNet embeddings."""

    INPUT_SIZE = 160

    def __init__(self, pretrained: str = "vggface2") -> None:
        root = Path(__file__).resolve().parent.parent.parent
        local_cache = root / "models" / "torch_cache"
        if local_cache.exists():
            os.environ.setdefault("TORCH_HOME", str(local_cache))

        self.device = torch.device("cpu")
        self.model = (
            InceptionResnetV1(pretrained=pretrained).eval().to(self.device)
        )

    def _align_and_crop(
        self,
        rgb_frame: np.ndarray,
        box: BoundingBox,
        left_eye: tuple[float, float] | None = None,
        right_eye: tuple[float, float] | None = None,
    ) -> np.ndarray:
        """Crop face with margin and align horizontally by eye centers when available."""
        h, w = rgb_frame.shape[:2]

        # Rotate frame around midpoint between eyes to normalize roll angle
        working = rgb_frame
        if left_eye is not None and right_eye is not None:
            dx = left_eye[0] - right_eye[0]
            dy = left_eye[1] - right_eye[1]
            if abs(dx) > 1.0:
                angle = float(np.degrees(np.arctan2(dy, dx)))
                if abs(angle) <= 35.0:
                    cx = (left_eye[0] + right_eye[0]) / 2.0
                    cy = (left_eye[1] + right_eye[1]) / 2.0
                    rot_mat = cv2.getRotationMatrix2D((cx, cy), angle, 1.0)
                    working = cv2.warpAffine(
                        rgb_frame,
                        rot_mat,
                        (w, h),
                        flags=cv2.INTER_LINEAR,
                        borderMode=cv2.BORDER_REPLICATE,
                    )

        # Add 15% padding around detected bounding box for full facial context
        pad_x = int(box.width * 0.15)
        pad_y = int(box.height * 0.15)
        x1 = max(0, box.x - pad_x)
        y1 = max(0, box.y - pad_y)
        x2 = min(w, box.x + box.width + pad_x)
        y2 = min(h, box.y + box.height + pad_y)

        crop = working[y1:y2, x1:x2]
        if crop.size == 0:
            raise ValueError("Empty face crop")

        resized = cv2.resize(
            crop,
            (self.INPUT_SIZE, self.INPUT_SIZE),
            interpolation=cv2.INTER_AREA,
        )
        return resized

    def embed(
        self,
        rgb_frame: np.ndarray,
        box: BoundingBox,
        left_eye: tuple[float, float] | None = None,
        right_eye: tuple[float, float] | None = None,
    ) -> np.ndarray:
        """Extract an L2-normalized 512-D embedding vector for a detected face."""
        face_rgb = self._align_and_crop(rgb_frame, box, left_eye, right_eye)
        # Standard FaceNet normalization: (pixel - 127.5) / 128.0
        tensor = torch.from_numpy(face_rgb).permute(2, 0, 1).float()
        tensor = (tensor - 127.5) / 128.0
        batch = tensor.unsqueeze(0).to(self.device)

        with torch.no_grad():
            embedding = self.model(batch).squeeze(0).cpu().numpy()

        return l2_normalize(embedding)
