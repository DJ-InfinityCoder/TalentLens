import logging
import os
import uuid
from datetime import UTC, datetime

import httpx


def trace_usage(run_id: str, metrics: dict) -> None:
    public = os.getenv("LANGFUSE_PUBLIC_KEY")
    secret = os.getenv("LANGFUSE_SECRET_KEY")
    if not public or not secret:
        return
    now = datetime.now(UTC).isoformat()
    endpoint = os.getenv("LANGFUSE_BASE_URL", "https://cloud.langfuse.com").rstrip("/")
    # Trace usage and latency only. Source documents and model outputs stay in TalentLens.
    trace = {"id": run_id, "name": "Candidate review", "timestamp": now}
    generation = {
        "id": str(uuid.uuid4()),
        "traceId": run_id,
        "name": metrics["agent"],
        "model": metrics["model"],
        "endTime": now,
        "metadata": {"latencyMs": metrics["latencyMs"]},
        "usage": {"input": metrics["inputTokens"], "output": metrics["outputTokens"]},
    }
    batch = [
        {"id": str(uuid.uuid4()), "type": kind, "timestamp": now, "body": body}
        for kind, body in (("trace-create", trace), ("generation-create", generation))
    ]
    try:
        response = httpx.post(
            endpoint + "/api/public/ingestion",
            json={"batch": batch},
            auth=(public, secret),
            timeout=3,
        )
        response.raise_for_status()
    except httpx.HTTPError:
        logging.getLogger(__name__).warning("Optional usage trace delivery failed")
