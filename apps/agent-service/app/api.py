from fastapi import APIRouter, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.contracts import Generation, Process
from app.documents import LIMIT, extract
from app.judges import ask
from app.tasks import process_candidate

router = APIRouter()


class Description(BaseModel):
    jdText: str = Field(min_length=20, max_length=60000)


@router.post("/v1/rubric/generate")
def generate(body: Description):
    return ask(
        "Job Intelligence",
        "MID",
        "Generate a job-related weighted rubric, explicit screening criteria and "
        "bias findings with neutral rewrites. Weights total 100.",
        body.jdText,
        Generation,
        [],
    )


@router.post("/v1/documents/text")
async def document_text(file: UploadFile):
    try:
        data = await file.read(LIMIT + 1)
        text, _ = extract(data)
        return {"text": text[:60000]}
    except Exception as error:
        raise HTTPException(422, "Provide an unlocked PDF or DOCX within the size limit") from error


@router.post("/v1/candidates/process", status_code=202)
def process(body: Process):
    process_candidate.delay(body.model_dump())
    return {"queued": True}
