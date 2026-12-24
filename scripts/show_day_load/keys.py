"""Sign-in tokens for sample riders on a test copy. The key is made fresh each run and never leaves the machine."""

import base64
import json
import time

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

KEY_ID = "load-test"
ONE_DAY_S = 86_400
COORDINATE_BYTES = 32


def b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


class Signer:
    def __init__(self) -> None:
        self._key = ec.generate_private_key(ec.SECP256R1())

    def jwks(self) -> dict:
        n = self._key.public_key().public_numbers()
        x, y = (b64(v.to_bytes(COORDINATE_BYTES, "big")) for v in (n.x, n.y))
        return {"keys": [{"kty": "EC", "crv": "P-256", "alg": "ES256", "use": "sig", "kid": KEY_ID, "x": x, "y": y}]}

    def token(self, role: str, sub: str | None = None) -> str:
        now = int(time.time())
        claims = {
            "role": role,
            "aud": "authenticated",
            "iat": now,
            "exp": now + ONE_DAY_S,
            **({"sub": sub} if sub else {}),
        }
        head = {"alg": "ES256", "typ": "JWT", "kid": KEY_ID}
        body = ".".join(b64(json.dumps(p).encode()) for p in (head, claims))
        r, s = decode_dss_signature(self._key.sign(body.encode(), ec.ECDSA(hashes.SHA256())))
        return f"{body}.{b64(r.to_bytes(COORDINATE_BYTES, 'big') + s.to_bytes(COORDINATE_BYTES, 'big'))}"

    def cookie(self, sub: str) -> str:
        """The value the app's own sign-in cookie would hold."""
        token = self.token("authenticated", sub)
        session = {
            "access_token": token,
            "refresh_token": "none",
            "token_type": "bearer",
            "expires_in": ONE_DAY_S,
            "expires_at": int(time.time()) + ONE_DAY_S,
            "user": {"id": sub},
        }
        return "base64-" + b64(json.dumps(session).encode())
