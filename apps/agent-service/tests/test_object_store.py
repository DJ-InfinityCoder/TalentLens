import httpx
import pytest

from app.object_store import read_presigned

HOST = "https://project.supabase.co"
PATH = "/storage/v1/object/sign/talentlens-resumes/resumes/" + "a" * 36


def test_presigned_download(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", HOST)
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=b"%PDF-test"))
    with httpx.Client(transport=transport) as client:
        monkeypatch.setattr(httpx, "stream", client.stream)
        assert read_presigned(HOST + PATH + "?token=test") == b"%PDF-test"


@pytest.mark.parametrize(
    "url",
    [
        "https://untrusted.example" + PATH,
        HOST + PATH.replace("talentlens-resumes", "another-bucket"),
        HOST + PATH.replace("/object/sign/", "/object/public/"),
    ],
)
def test_rejects_unexpected_object_locations(monkeypatch, url):
    monkeypatch.setenv("SUPABASE_URL", HOST)
    with pytest.raises(ValueError, match="Invalid Supabase Storage location"):
        read_presigned(url)
