"""Authentication and biometric embedding encryption utilities."""

from __future__ import annotations

import base64
import hmac
import json
from typing import Sequence

from cryptography.fernet import Fernet, InvalidToken
from fastapi import Header, HTTPException, status

from app.config import get_settings


def verify_service_key(
    x_ai_service_key: str | None = Header(default=None, alias="X-AI-Service-Key"),
) -> str:
    """Validate internal service-to-service API key from Express backend."""
    settings = get_settings()
    if not x_ai_service_key or not hmac.compare_digest(
        x_ai_service_key, settings.ai_service_key
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: invalid or missing X-AI-Service-Key",
        )
    return x_ai_service_key


def _get_fernet() -> Fernet:
    settings = get_settings()
    if not settings.biometric_encryption_key:
        raise ValueError("BIOMETRIC_ENCRYPTION_KEY is not configured")
    raw = settings.biometric_encryption_key.encode("utf-8")
    # Accept either a standard 44-char Fernet key or arbitrary passphrase-derived 32 bytes
    try:
        return Fernet(raw)
    except Exception:
        padded = base64.urlsafe_b64encode(raw.ljust(32, b"0")[:32])
        return Fernet(padded)


def encrypt_embedding(embedding: Sequence[float]) -> str:
    """Encrypt a float embedding vector into an authenticated ciphertext string."""
    fernet = _get_fernet()
    payload = json.dumps([float(x) for x in embedding]).encode("utf-8")
    return fernet.encrypt(payload).decode("utf-8")


def decrypt_embedding(token: str) -> list[float]:
    """Decrypt a protected embedding token back into a list of floats."""
    fernet = _get_fernet()
    try:
        raw = fernet.decrypt(token.encode("utf-8"))
        values = json.loads(raw.decode("utf-8"))
        return [float(x) for x in values]
    except (InvalidToken, ValueError, TypeError) as exc:
        raise ValueError("Failed to decrypt biometric embedding") from exc
