"""Loopback-only Playwright fixture. Import this module exclusively from the test runner."""

from unittest.mock import patch

from app import api, screen, tasks
from app.contracts import Assessment, Evidence, Generation, Integrity, Lead, Profile, Skeptic
from app.main import app


def fixture_call(name, tier, instruction, data, schema, runs):
    if schema is Generation:
        return Generation.model_validate(
            {
                "rubric": {
                    "mustHave": ["SQL"],
                    "niceToHave": ["Python"],
                    "technical": 50,
                    "impact": 30,
                    "potential": 20,
                    "shortlist": 80,
                    "hold": 60,
                    "criteria": [],
                },
                "biasFindings": [],
            }
        )
    if schema is Integrity:
        result = Integrity(suspicious=False, confidence=0.1, excerpts=[])
    elif schema is Profile:
        result = Profile(roles=[], totalYears=2, gaps=[], education=[], facts=[])
    elif schema is Lead:
        result = Lead(
            summary="Verified database delivery experience.",
            interviewQuestions=["How did you measure the improvement?"],
        )
    elif schema is Skeptic:
        result = Skeptic(adjustedScore=83, challenges=[])
    else:
        result = Assessment(
            score=85,
            pros=[Evidence(point="Delivered SQL services", evidenceQuote="Built SQL services.")],
            cons=[],
        )
    runs.append(
        dict(
            agent=name,
            model="fixture-gemini",
            inputTokens=10,
            outputTokens=5,
            latencyMs=1,
            costUsd=0,
            output=result.model_dump(),
        )
    )
    return result


def fixture_drive(file_id: str) -> bytes:
    import pymupdf

    if file_id.startswith("unshared_"):
        raise ValueError("Enable link sharing on this Drive file")
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((50, 70), "Built SQL services. Reference " + file_id)
        return pdf.tobytes()


patch.object(tasks, "drive_file", fixture_drive).start()
# Callbacks, parsing, quote checks, decisions, and all database writes use production code.
for module in (api, screen, tasks):
    patch.object(module, "ask", fixture_call).start()
patch.object(screen, "synthesize", fixture_call).start()
patch.object(tasks, "redact", lambda text: text).start()
patch.object(screen, "redact", lambda text: text).start()
patch.object(
    tasks.process_candidate, "delay", lambda payload: tasks.process_candidate.run(payload)
).start()

__all__ = ["app"]
