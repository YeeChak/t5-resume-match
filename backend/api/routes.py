from fastapi import APIRouter, Request

from backend.api import analysis, analytics, jobs, resumes

router = APIRouter(prefix="/api/v1")


@router.get("/modules", tags=["core"])
def modules(request: Request):
    return {name: {"is_mock": item.is_mock} for name, item in request.app.state.providers.items()}


for feature in (resumes, jobs, analysis, analytics):
    router.include_router(feature.router)
