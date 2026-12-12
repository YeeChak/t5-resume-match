from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response, UploadFile

from backend.api.dependencies import DB, Limit, Offset, mark_mock
from backend.api.documents import read_document
from backend.core.resumes import (
    parse_resume_data,
    read_resume,
    read_resumes,
    remove_resumes,
    save_resume,
)
from backend.core.screenshot import recognize
from backend.schemas.contracts import (
    Resume,
    ResumeData,
    TextInput,
)

router = APIRouter()


@router.post("/resumes/parse", response_model=Resume, status_code=201, tags=["resume"])
def parse_resume(data: TextInput, request: Request, response: Response, db: DB):
    provider = request.app.state.providers["resume"]
    result = parse_resume_data(provider, data)
    mark_mock(response, provider.is_mock)
    return save_resume(db, result, is_mock=provider.is_mock)


@router.post("/resumes/preview", response_model=ResumeData, tags=["resume"])
def preview_resume(data: TextInput, request: Request, response: Response):
    """Parse an editable draft without creating a persisted resume."""
    provider = request.app.state.providers["resume"]
    result = parse_resume_data(provider, data)
    mark_mock(response, provider.is_mock)
    return result


@router.post("/resumes/upload-preview", response_model=ResumeData, tags=["resume"])
def preview_resume_upload(file: UploadFile, request: Request, response: Response):
    """Extract text into the same editable preview; never write a resume or original file."""
    if (file.content_type or "").startswith("image/") or (file.filename or "").lower().endswith(
        (".png", ".jpg", ".jpeg", ".webp")
    ):
        config = request.app.state.ai_settings.vision_config()
        result = recognize(file, config, "resume")
        mark_mock(response, False)
        return result
    text = read_document(file)
    try:
        return preview_resume(TextInput(raw_text=text), request, response)
    except HTTPException as exc:
        # Return the extracted source only to the uploading client, never to logs or storage.
        detail = exc.detail if isinstance(exc.detail, dict) else {"message": exc.detail}
        raise HTTPException(exc.status_code, {**detail, "raw_text": text}) from None


@router.post("/resumes", response_model=Resume, status_code=201, tags=["resume"])
def create_resume(data: ResumeData, response: Response, db: DB):
    mark_mock(response, False)
    return save_resume(db, data, is_mock=False)


@router.get("/resumes", response_model=list[Resume], tags=["resume"])
def list_resumes(
    response: Response,
    db: DB,
    limit: Limit = 20,
    offset: Offset = 0,
    order: Literal["asc", "desc"] = "asc",
):
    records, is_mock = read_resumes(db, limit, offset, order)
    mark_mock(response, is_mock)
    return records


@router.get("/resumes/{identifier}", response_model=Resume, tags=["resume"])
def get_resume(identifier: str, response: Response, db: DB):
    record, is_mock = read_resume(db, identifier)
    mark_mock(response, is_mock)
    return record


@router.delete("/resumes", response_model=dict[str, int], tags=["resume"])
def clear_resumes(db: DB):
    return remove_resumes(db)


@router.delete("/resumes/{identifier}", response_model=dict[str, int], tags=["resume"])
def delete_resume(identifier: str, db: DB):
    return remove_resumes(db, identifier)
