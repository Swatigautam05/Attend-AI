"""In-memory image decoding helpers (no raw face images persisted to disk)."""

from __future__ import annotations

import base64
import hashlib
import binascii

import cv2
import numpy as np


MAX_IMAGE_DIM = 4096


def decode_base64_image(raw_b64: str) -> tuple[np.ndarray, str]:
    """Decode a base64 or data-URI image into an RGB NumPy array and SHA-256 digest."""
    if not raw_b64 or not isinstance(raw_b64, str):
        raise ValueError("Empty image payload")

    payload = raw_b64.strip()
    if payload.startswith("data:") and "," in payload:
        payload = payload.split(",", 1)[1]

    try:
        image_bytes = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("Invalid base64 image encoding") from exc

    if not image_bytes:
        raise ValueError("Decoded image bytes are empty")

    frame_hash = hashlib.sha256(image_bytes).hexdigest()
    np_buf = np.frombuffer(image_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(np_buf, cv2.IMREAD_COLOR)
    if bgr is None or bgr.size == 0:
        raise ValueError("Unable to decode image bytes as JPEG/PNG")

    h, w = bgr.shape[:2]
    if h > MAX_IMAGE_DIM or w > MAX_IMAGE_DIM:
        raise ValueError(f"Image dimensions {w}x{h} exceed limit {MAX_IMAGE_DIM}px")

    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    return rgb, frame_hash
