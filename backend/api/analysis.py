from fastapi import APIRouter, Depends, Request

from backend.api.ai_settings import local_settings
from backend.api.dependencies import DB
from backend.core.agent import run_agent
from backend.core.services import (
    assessing,
    diagnosing,
    diagnosis_response,
    match_response,
    matching,
    read_diagnosis,
    read_match,
    run_workflow,
)
from backend.schemas.agent import AgentRequest, AgentResult
from backend.schemas.contracts import (
    DiagnosisRecord,
    MatchRecord,
    PairInput,
    WorkflowResult,
)

router = APIRouter()


@router.post(
    "/agent/runs", response_model=AgentResult, tags=["core"], dependencies=[Depends(local_settings)]
)
def agent(data: AgentRequest, request: Request):
    return run_agent(request.app.state.engine, request.app.state.providers, data)


@router.post("/matches", response_model=MatchRecord, status_code=201, tags=["jobs"])
def create_match(data: PairInput, request: Request, db: DB):
    return match_response(matching(db, request.app.state.providers, data))


@router.get("/matches/{identifier}", response_model=MatchRecord, tags=["jobs"])
def get_match(identifier: str, db: DB):
    return read_match(db, identifier)


@router.post("/matches/{identifier}/assessment", response_model=MatchRecord, tags=["jobs"])
def assess_match(identifier: str, request: Request, db: DB):
    return match_response(assessing(db, request.app.state.providers, identifier))


@router.post("/diagnoses", response_model=DiagnosisRecord, status_code=201, tags=["diagnosis"])
def create_diagnosis(data: PairInput, request: Request, db: DB):
    return diagnosis_response(diagnosing(db, request.app.state.providers, data))


@router.get("/diagnoses/{identifier}", response_model=DiagnosisRecord, tags=["diagnosis"])
def get_diagnosis(identifier: str, db: DB):
    return read_diagnosis(db, identifier)


@router.post("/workflow", response_model=WorkflowResult, status_code=201, tags=["core"])
def workflow(data: PairInput, request: Request, db: DB):
    return run_workflow(db, request.app.state.providers, data)
