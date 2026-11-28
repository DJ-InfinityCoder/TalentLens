import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_authentication(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AGENT_API_KEY", "test-agent-key")
    assert client.get("/health").status_code == 401
    assert client.get("/health", headers={"X-Api-Key": "bad"}).status_code == 401
    response = client.get("/health", headers={"X-Api-Key": "test-agent-key"})
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_fails_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AGENT_API_KEY", raising=False)
    assert client.get("/health", headers={"X-Api-Key": "test-agent-key"}).status_code == 401
