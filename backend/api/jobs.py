from fastapi import APIRouter, Request, Response, UploadFile

from backend.api.dependencies import DB, Limit, Offset, mark_mock
from backend.api.documents import read_document
from backend.core.jobs import read_job, read_jobs, save_job
from backend.core.screenshot import recognize, recognize_content
from backend.schemas.contracts import (
    JD,
    JDCreate,
    TextInput,
)

router = APIRouter()


@router.post("/jobs/upload-preview", response_model=JDCreate, tags=["jobs"])
def preview_job_upload(file: UploadFile, request: Request, response: Response):
    config = request.app.state.ai_settings.vision_config()
    result = recognize(file, config, "job")
    mark_mock(response, False)
    return result


@router.post("/jobs/preview", response_model=JDCreate, tags=["jobs"])
def preview_job_text(data: TextInput, request: Request, response: Response):
    result = recognize_content(
        request.app.state.ai_settings.vision_config(), "job", raw_text=data.raw_text
    )
    mark_mock(response, False)
    return result


@router.post("/jobs/extract-text", response_model=TextInput, tags=["jobs"])
def extract_job_document(file: UploadFile):
    """Extract a local document only; a separate explicit request invokes the model."""
    return TextInput(raw_text=read_document(file, job=True))


@router.post("/jobs", response_model=JD, status_code=201, tags=["jobs"])
def create_job(data: JDCreate, request: Request, response: Response, db: DB):
    provider = request.app.state.providers["jobs"]
    mark_mock(response, provider.is_mock)
    return save_job(db, provider, data)


@router.get("/jobs", response_model=list[JD], tags=["jobs"])
def list_jobs(response: Response, db: DB, limit: Limit = 20, offset: Offset = 0):
    records, is_mock = read_jobs(db, limit, offset)
    mark_mock(response, is_mock)
    return records


@router.get("/jobs/{identifier}", response_model=JD, tags=["jobs"])
def get_job(identifier: str, response: Response, db: DB):
    record, is_mock = read_job(db, identifier)
    mark_mock(response, is_mock)
    return record
