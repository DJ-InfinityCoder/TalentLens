import hashlib
import hmac
import time


def callback_headers(body: bytes, secret: str, timestamp: int | None = None) -> dict[str, str]:
    if not secret:
        raise ValueError("A callback secret is required")
    stamp = str(int(time.time()) if timestamp is None else timestamp)
    signature = hmac.new(secret.encode(), stamp.encode() + b"." + body, hashlib.sha256)
    return {
        "Content-Type": "application/json",
        "X-Timestamp": stamp,
        "X-Signature": "sha256=" + signature.hexdigest(),
    }
