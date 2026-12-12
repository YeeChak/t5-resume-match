from typing import Annotated

from fastapi import Depends, Query, Request, Response
from sqlalchemy.orm import Session


def session_dependency(request: Request):
    with Session(request.app.state.engine) as session, session.begin():
        yield session


DB = Annotated[Session, Depends(session_dependency, scope="function")]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


def mark_mock(response: Response, is_mock: bool):
    response.headers["X-T5-Mock"] = str(is_mock).lower()
