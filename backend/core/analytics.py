from datetime import date

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.core.services import invoke
from backend.models.entities import JDRow
from backend.schemas.contracts import (
    JD,
    AnalysisResponse,
    AnalysisResult,
    AnalysisScope,
    SourceType,
)


def analyze_market(
    db: Session,
    provider,
    source_type: SourceType | None,
    date_from: date | None,
    date_to: date | None,
) -> AnalysisResponse:
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, "采集日期起点不能晚于终点。")
    rows = db.scalars(
        select(JDRow).order_by(JDRow.created_at, JDRow.id).execution_options(yield_per=256)
    )
    selected, mocks, excluded_mocks = [], 0, 0
    available = 0
    for row in rows:
        available += 1
        job = JD(id=row.id, **row.payload)
        if source_type is not None and job.source_type != source_type:
            continue
        if date_from and (job.collected_at is None or job.collected_at < date_from):
            continue
        if date_to and (job.collected_at is None or job.collected_at > date_to):
            continue
        if source_type == "real" and row.is_mock:
            excluded_mocks += 1
            continue
        selected.append(job)
        mocks += row.is_mock
    result = invoke(provider, "analyze", AnalysisResult, selected)
    return AnalysisResponse(
        **result.model_dump(),
        is_mock=provider.is_mock or mocks > 0,
        scope=AnalysisScope(
            source_type=source_type,
            date_from=date_from,
            date_to=date_to,
            available_count=available,
            selected_count=len(selected),
            mock_count=mocks,
            excluded_mock_count=excluded_mocks,
        ),
    )
