import os
from secrets import compare_digest
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException

from app.api import router

app = FastAPI(title="TalentLens Agent Service", docs_url=None, redoc_url=None, openapi_url=None)


def require_api_key(x_api_key: Annotated[str | None, Header()] = None) -> None:
    expected = os.environ.get("AGENT_API_KEY")
    if not expected or not x_api_key or not compare_digest(x_api_key.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Invalid API key")


@app.get("/health", dependencies=[Depends(require_api_key)])
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(router, dependencies=[Depends(require_api_key)])
