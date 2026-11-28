import hashlib
import hmac

from app.security.hmac import callback_headers


def test_callback_signature_covers_timestamp_and_raw_body() -> None:
    body = b'{"eventId":"callback-test"}\n'
    timestamp = 1_700_000_000
    expected = hmac.new(b"secret", b"1700000000." + body, hashlib.sha256).hexdigest()
    assert callback_headers(body, "secret", timestamp) == {
        "Content-Type": "application/json",
        "X-Timestamp": "1700000000",
        "X-Signature": "sha256=" + expected,
    }
