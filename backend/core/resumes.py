from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from backend.core.services import (
    new_id,
    require_row,
)
from backend.models.entities import DiagnosisRow, MatchRow, ResumeRow
from backend.modules.resume.ai import ResumeAIError
from backend.schemas.contracts import (
    Resume,
    ResumeData,
)


def parse_resume_data(provider, data):
    try:
        result = provider.service.parse(data)
        result = ResumeData.model_validate(
            result.model_dump() if isinstance(result, ResumeData) else result, strict=True
        )
    except ResumeAIError as exc:
        raise HTTPException(exc.status_code, {"code": exc.code, "message": exc.message}) from None
    except Exception:
        raise HTTPException(502, "AI 暂时无法识别这份简历。请重试或手动填写。") from None
    if result.raw_text != data.raw_text:
        raise HTTPException(502, "简历解析未保留原文")
    return result


def save_resume(db: Session, data: ResumeData, *, is_mock: bool) -> Resume:
    row = ResumeRow(id=new_id("resume"), payload=data.model_dump(), is_mock=is_mock)
    db.add(row)
    db.flush()
    return Resume(id=row.id, **row.payload)


def remove_resumes(db: Session, identifier: str | None = None):
    # Lock parents before removing children so concurrent PostgreSQL pair writes
    # cannot leave new references between child deletion and parent deletion.
    query = select(ResumeRow.id).order_by(ResumeRow.id).with_for_update()
    if identifier is not None:
        query = query.where(ResumeRow.id == identifier)
    identifiers = db.scalars(query).all()
    if identifier is not None and not identifiers:
        raise HTTPException(404, "记录不存在")
    if identifiers:
        # Existing pair foreign keys are restrictive; all work shares the request
        # transaction. PostgreSQL vector foreign keys already use ON DELETE CASCADE.
        for model in (MatchRow, DiagnosisRow):
            db.execute(delete(model).where(model.resume_id.in_(identifiers)))
        db.execute(delete(ResumeRow).where(ResumeRow.id.in_(identifiers)))
    return {"deleted_count": len(identifiers)}


def read_resumes(db: Session, limit: int, offset: int, order) -> tuple[list[Resume], bool]:
    ordering = (ResumeRow.created_at, ResumeRow.id)
    if order == "desc":
        ordering = tuple(column.desc() for column in ordering)
    rows = db.scalars(select(ResumeRow).order_by(*ordering).offset(offset).limit(limit)).all()
    return [Resume(id=row.id, **row.payload) for row in rows], any(row.is_mock for row in rows)


def read_resume(db: Session, identifier: str) -> tuple[Resume, bool]:
    row = require_row(db, ResumeRow, identifier)
    return Resume(id=row.id, **row.payload), row.is_mock
