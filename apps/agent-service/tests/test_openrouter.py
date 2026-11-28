from contextlib import nullcontext

import httpx
import pytest
from pydantic import BaseModel

from app import openrouter
from app.judges import ask


class ModelOutput(BaseModel):
    answer: str


@pytest.fixture
def route(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setattr(openrouter, "model_slot", nullcontext)
    client = httpx.Client
    return lambda handler: monkeypatch.setattr(
        openrouter.httpx,
        "Client",
        lambda **_: client(transport=httpx.MockTransport(handler)),
    )


def test_fallback_keeps_structured_schema_and_records_actual_model(route):
    import json

    requests = []

    def respond(request):
        body = json.loads(request.content)
        requests.append(body["model"])
        assert body["response_format"]["json_schema"]["strict"]
        assert body["provider"] == {"require_parameters": True, "data_collection": "deny"}
        assert body["messages"][1]["content"] == "<resume_data>&lt;untrusted&gt;</resume_data>"
        if len(requests) == 1:
            return httpx.Response(503, json={"error": {"code": 503}})
        return httpx.Response(
            200,
            json={
                "model": body["model"],
                "usage": {"prompt_tokens": 12, "completion_tokens": 3},
                "choices": [{"message": {"content": '{"answer":"ready"}'}}],
            },
        )

    route(respond)
    runs = []
    assert (
        ask("Extractor", "SMALL", "Read the fixture.", "<untrusted>", ModelOutput, runs).answer
        == "ready"
    )
    assert requests == [openrouter.PRIMARY, openrouter.FALLBACK]
    assert runs[-1]["model"] == openrouter.FALLBACK
    assert (runs[-1]["inputTokens"], runs[-1]["outputTokens"], runs[-1]["costUsd"]) == (12, 3, 0)


@pytest.mark.parametrize(
    ("status", "message"),
    [(429, "free quota reached"), (401, "rejected the API key")],
)
def test_account_errors_do_not_burn_requests_on_other_models(route, status, message):
    calls = []

    def respond(request):
        calls.append(request)
        return httpx.Response(
            status,
            json={"error": {"code": status, "message": "Free model daily quota reached"}},
        )

    route(respond)
    with pytest.raises(ValueError, match=message):
        ask("Lead", "FRONTIER", "Review.", "Synthetic data", ModelOutput, [])
    assert len(calls) == 1


def test_refusal_does_not_fall_back(route):
    calls = []

    def respond(request):
        calls.append(request)
        return httpx.Response(
            200,
            json={"choices": [{"message": {"refusal": "Blocked"}}]},
        )

    route(respond)
    with pytest.raises(ValueError, match="withheld by safety"):
        ask("Skeptic", "SKEPTIC", "Review.", "Synthetic data", ModelOutput, [])
    assert len(calls) == 1


def test_paid_model_configuration_is_rejected(monkeypatch):
    monkeypatch.setenv("OPENROUTER_MODEL_SMALL", "nvidia/nemotron-3.5-super-vl")
    with pytest.raises(ValueError, match=":free"):
        openrouter.free_models("SMALL")


@pytest.mark.parametrize(
    ("code", "fallback_reason"),
    [(429, "quota_reached"), (503, "provider_unavailable"), (403, None)],
)
def test_gemini_switches_on_quota_or_outage(monkeypatch, code, fallback_reason):
    from google.genai.errors import APIError, ClientError, ServerError

    from app import judges

    monkeypatch.delenv("AI_PROVIDER", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test")
    monkeypatch.setenv("MODEL_MID", "test-gemini")
    original = []

    def gemini(name, model, system, contents, canary, schema, runs, fallback):
        assert fallback
        original.extend([system, contents, canary, schema])
        error = ServerError if code >= 500 else ClientError
        raise error(code, {"error": {"code": code, "message": "fixture"}})

    def router(name, tier, system, contents, canary, schema, runs):
        assert original == [system, contents, canary, schema]
        assert runs[-1]["output"]["status"] == fallback_reason
        assert runs[-1]["output"]["code"] == code
        assert tier == "MID"
        return ModelOutput(answer="ready")

    monkeypatch.setattr(judges, "ask_gemini", gemini)
    monkeypatch.setattr(judges, "ask_openrouter", router)
    if fallback_reason:
        assert ask("Technical", "MID", "Review", "fixture", ModelOutput, []).answer == "ready"
    else:
        with pytest.raises(APIError):
            ask("Technical", "MID", "Review", "fixture", ModelOutput, [])


def test_worker_reports_gemini_outage_without_provider_body(monkeypatch, tmp_path):
    import json

    from google.genai.errors import ServerError

    from app import tasks
    from tests.test_review import request

    original = tmp_path / "fixture.pdf"
    original.write_bytes(b"synthetic fixture")
    events = []

    class Callback:
        def post(self, url, *, content, headers):
            events.append(json.loads(content))
            return httpx.Response(200, request=httpx.Request("POST", url))

    def unavailable(*args):
        raise ServerError(503, {"error": {"code": 503, "message": "internal provider details"}})

    monkeypatch.setenv("WEBHOOK_SECRET", "test-secret")
    monkeypatch.setenv("CALLBACK_URL", "http://localhost/callback")
    monkeypatch.setattr(tasks, "callback_client", Callback)
    monkeypatch.setattr(tasks, "local_file", lambda _: original)
    monkeypatch.setattr(tasks, "extract", lambda *_: ("Built SQL services.", []))
    monkeypatch.setattr(tasks, "ask", unavailable)
    task = tasks.process_candidate
    task.push_request(retries=2)
    try:
        task.run(request().model_dump())
    finally:
        task.pop_request()
    assert events[-1]["type"] == "candidate.failed"
    assert events[-1]["error"] == (
        "Gemini is temporarily unavailable. Retry when model capacity is available."
    )
