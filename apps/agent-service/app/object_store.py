import os
import re
from urllib.parse import urlparse

import httpx

from app.documents import LIMIT


def read_presigned(url: str) -> bytes:
    bucket = os.getenv("SUPABASE_STORAGE_BUCKET") or "talentlens-resumes"
    origin = urlparse(os.environ.get("SUPABASE_URL", ""))
    parsed = urlparse(url)
    prefix = f"/storage/v1/object/sign/{bucket}/resumes/"
    if (
        origin.scheme != "https"
        or not origin.hostname
        or parsed.scheme != "https"
        or parsed.netloc != origin.netloc
        or parsed.username
        or not parsed.path.startswith(prefix)
        or not re.fullmatch(r"[a-f0-9-]{36}", parsed.path[len(prefix):])
    ):
        raise ValueError("Invalid Supabase Storage location")
    with httpx.stream("GET", url, timeout=30, follow_redirects=False) as response:
        response.raise_for_status()
        result = bytearray()
        for chunk in response.iter_bytes(65536):
            result.extend(chunk)
            if len(result) > LIMIT:
                raise ValueError("File exceeds 10 MB")
        return bytes(result)
