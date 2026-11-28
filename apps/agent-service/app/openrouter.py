import os
import re
import time
from typing import Any

import httpx
from pydantic import BaseModel, ValidationError

from app.limits import model_slot

API_URL = "https://openrouter.ai/api/v1/chat/completions"
PRIMARY = "inclusionai/ling-3.2-flash:free"
FALLBACK = "dots-studio/dots-3-note-preview:free"
SKEPTIC = "baidu/ernie-5.5-flash-preview:free"


def free_models(tier: str) -> tuple[str, ...]:
    default = SKEPTIC if tier == "SKEPTIC" else PRIMARY
    fallback_key = "OPENROUTER_SKEPTIC_FALLBACKS" if tier == "SKEPTIC" else "OPENROUTER_FALLBACKS"
    primary = os.getenv("OPENROUTER_MODEL_" + tier) or default
    models = tuple(
        dict.fromkeys(
            model.strip()
            for model in (primary, *(os.getenv(fallback_key) or FALLBACK).split(","))
            if model.strip()
        )
    )
    if not 1 <= len(models) <= 3 or any(
        not re.fullmatch(r"[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+:free", model) for model in models
    ):
        raise ValueError("Use one to three fixed OpenRouter model IDs ending in :free.")
    return models


def strict_schema(value: Any) -> None:
    if isinstance(value, list):
        for item in value:
            strict_schema(item)
    elif isinstance(value, dict):
        value.pop("default", None)
        if "properties" in value:
            value["additionalProperties"] = False
            value["required"] = list(value["properties"])
        for key, item in value.items():
            if key in ("properties", "$defs"):
                for child in item.values():
                    strict_schema(child)
            else:
                strict_schema(item)


def response_object(response: httpx.Response) -> dict:
    try:
        payload = response.json()
    except ValueError:
        return {}
    return payload if isinstance(payload, dict) else {}


def ask_openrouter(
    name: str,
    tier: str,
    system: str,
    contents: str,
    canary: str,
    schema: type[BaseModel],
    runs: list,
) -> BaseModel:
    models = free_models(tier)
    key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if not key:
        raise ValueError("OpenRouter needs OPENROUTER_API_KEY in the agent environment.")
    definition = schema.model_json_schema()
    strict_schema(definition)
    with model_slot(), httpx.Client(timeout=45, trust_env=False) as client:
        for model in models:
            started = time.monotonic()
            try:
                response = client.post(
                    API_URL,
                    headers={"Authorization": f"Bearer {key}", "X-OpenRouter-Title": "TalentLens"},
                    json={
                        "model": model,
                        "messages": [
                            {"role": "system", "content": system},
                            {"role": "user", "content": contents},
                        ],
                        "temperature": 0,
                        "max_tokens": 4096,
                        "provider": {"require_parameters": True, "data_collection": "deny"},
                        "response_format": {
                            "type": "json_schema",
                            "json_schema": {
                                "name": schema.__name__,
                                "strict": True,
                                "schema": definition,
                            },
                        },
                    },
                )
            except httpx.TransportError:
                runs.append(
                    {
                        "agent": name,
                        "model": model,
                        "inputTokens": 0,
                        "outputTokens": 0,
                        "latencyMs": round((time.monotonic() - started) * 1000),
                        "costUsd": 0,
                        "output": {"status": "network_error"},
                    }
                )
                continue
            body = response_object(response)
            usage = body.get("usage") or {}
            metrics = dict(
                agent=name,
                model=body.get("model") or model,
                inputTokens=usage.get("prompt_tokens") or 0,
                outputTokens=usage.get("completion_tokens") or 0,
                latencyMs=round((time.monotonic() - started) * 1000),
                costUsd=0,
            )
            error = body.get("error") or {}
            if response.is_error or error:
                status = error.get("code", response.status_code)
                metadata = error.get("metadata") or {}
                runs.append(dict(**metrics, output={"status": "provider_error", "code": status}))
                if status in (401, 402):
                    raise ValueError("OpenRouter rejected the API key or account.")
                if status == 403:
                    raise ValueError(
                        "OpenRouter blocked the request. Check your key and account policies."
                    )
                if status == 429 and (
                    metadata.get("limit_source")
                    or re.search(
                        r"per[- ]day|daily (?:cap|quota|limit)|account(?:-wide)? rate limit",
                        str(error.get("message", "")),
                        re.I,
                    )
                ):
                    raise ValueError("OpenRouter free quota reached. Retry when your quota resets.")
                continue

            choices = body.get("choices") or []
            choice = choices[0] if choices else {}
            message = choice.get("message") or {}
            raw = message.get("content") or ""
            if (
                message.get("refusal")
                or choice.get("finish_reason") == "content_filter"
                or canary in raw
            ):
                runs.append(dict(**metrics, output={"status": "withheld"}))
                raise ValueError("Model output withheld by safety checks")
            try:
                result = schema.model_validate_json(raw)
            except ValidationError:
                runs.append(dict(**metrics, output={"status": "invalid_schema"}))
                continue
            runs.append(dict(**metrics, output=result.model_dump()))
            return result

    raise ValueError("No configured free OpenRouter model returned a valid result.")
