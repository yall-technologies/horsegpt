"""Encrypt and decrypt backup archives with a key from the environment. Fail closed."""

from __future__ import annotations

import hashlib
import os
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

NONCE_LEN = 12


class CryptoError(Exception):
    """Encryption key missing or the archive cannot be decrypted."""


def key_from_env(env: dict[str, str] | None = None) -> bytes:
    env = env if env is not None else dict(os.environ)
    raw = (env.get("BACKUP_ENCRYPTION_KEY") or "").strip()
    if not raw:
        raise CryptoError("BACKUP_ENCRYPTION_KEY is missing; backup encryption fails closed")
    return hashlib.sha256(raw.encode("utf-8")).digest()


def encrypt_file(src: Path, dest: Path, key: bytes) -> Path:
    nonce = os.urandom(NONCE_LEN)
    payload = AESGCM(key).encrypt(nonce, src.read_bytes(), None)
    dest.write_bytes(nonce + payload)
    return dest


def decrypt_file(src: Path, dest: Path, key: bytes) -> Path:
    blob = src.read_bytes()
    if len(blob) <= NONCE_LEN:
        raise CryptoError(f"{src.name} is too short to be an encrypted backup")
    nonce, payload = blob[:NONCE_LEN], blob[NONCE_LEN:]
    try:
        plain = AESGCM(key).decrypt(nonce, payload, None)
    except Exception as err:
        raise CryptoError(f"could not decrypt {src.name}") from err
    dest.write_bytes(plain)
    return dest
