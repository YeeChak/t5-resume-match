from typing import Annotated, Literal

from pydantic import Field, StrictBool, StrictInt

from backend.schemas.contracts import Contract, Label, PairInput


class AgentRequest(PairInput):
    goal: Literal["revision", "interview"] = "revision"
    use_model: StrictBool = False
    exclude: list[Annotated[str, Field(min_length=1, max_length=500)]] = Field(
        default_factory=list, max_length=10
    )


class Decision(Contract):
    tool: Literal["lookup", "expand", "practice", "revise", "audit"]
    focus: list[StrictInt] = Field(min_length=1, max_length=5)


class Plan(Contract):
    steps: list[Decision] = Field(min_length=1, max_length=3)


class Trace(Decision):
    source: Literal["local", "model"]
    hits: int


class Finding(Contract):
    skill: Label
    covered: bool
    evidence: str | None = None
    method: Literal["direct", "lexical", "hybrid", "dense"] | None = None
    action: str = ""


class AgentResult(Contract):
    findings: list[Finding]
    trace: list[Trace]
    notices: list[str]
    total: int
    model_calls: int
