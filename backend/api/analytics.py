from datetime import date
from typing import Literal

from fastapi import APIRouter, Request

from backend.api.dependencies import DB
from backend.core.analytics import analyze_market
from backend.core.external_jobs import import_external_jobs
from backend.core.market_samples import import_sample_jobs
from backend.schemas.contracts import (
    AnalysisResponse,
    ExternalImportResult,
    SampleImportResult,
    SourceType,
)

router = APIRouter()


@router.get("/analytics", response_model=AnalysisResponse, tags=["analytics"])
def analytics(
    request: Request,
    db: DB,
    source_type: SourceType | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
):
    return analyze_market(
        db, request.app.state.providers["analytics"], source_type, date_from, date_to
    )


@router.post("/analytics/sample-jobs", response_model=SampleImportResult, tags=["analytics"])
def import_market_jobs(request: Request, db: DB):
    return import_sample_jobs(db, request.app.state.providers["jobs"])


@router.post("/analytics/external-jobs", response_model=ExternalImportResult, tags=["analytics"])
def import_external_market_jobs(
    request: Request, db: DB, source: Literal["jobicy", "ncss"] = "jobicy"
):
    return import_external_jobs(db, request.app.state.providers["jobs"], source)
