from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.core.services import new_id, parse_job_data, require_row
from backend.models.entities import JDRow
from backend.schemas.contracts import JD, JDCreate


def save_job(db: Session, provider, data: JDCreate) -> JD:
    result = parse_job_data(provider, data)
    row = JDRow(id=new_id("jd"), payload=result.model_dump(mode="json"), is_mock=provider.is_mock)
    db.add(row)
    db.flush()
    return JD(id=row.id, **row.payload)


def read_jobs(db: Session, limit: int, offset: int) -> tuple[list[JD], bool]:
    rows = db.scalars(
        select(JDRow).order_by(JDRow.created_at, JDRow.id).offset(offset).limit(limit)
    ).all()
    return [JD(id=row.id, **row.payload) for row in rows], any(row.is_mock for row in rows)


def read_job(db: Session, identifier: str) -> tuple[JD, bool]:
    row = require_row(db, JDRow, identifier)
    return JD(id=row.id, **row.payload), row.is_mock
