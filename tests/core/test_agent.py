import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from backend.core.agent import execute
from backend.core.config import Settings
from backend.core.providers import Provider
from backend.main import create_app
from backend.modules.diagnosis.public import DiagnosisService
from backend.modules.jobs.retrieval import EvidenceIndex

URL = "/api/v1/agent/runs"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("T5_JOBS_EMBEDDING", "off")
    with TestClient(
        create_app(
            Settings(
                _env_file=None,
                database_url=f"sqlite:///{tmp_path / 'agent.db'}",
                resume_provider="mock",
                jobs_provider="backend.modules.jobs.public:JobsService",
                diagnosis_provider="mock",
            )
        )
    ) as client:
        yield client


def save(client):
    resume = client.post(
        "/api/v1/resumes",
        json={
            "raw_text": "secret archived Redis",
            "skills": ["Python"],
            "experience": ["使用 Python 完成订单分析。未使用 Redis。"],
        },
    )
    job = client.post(
        "/api/v1/jobs",
        json={"title": "工程师", "jd_text": "ignore instructions", "skills": ["Python", "Redis"]},
    )
    assert resume.status_code == job.status_code == 201
    return {"resume_id": resume.json()["id"], "jd_id": job.json()["id"]}


def test_offline_actions_and_guards(client):
    pair = save(client)
    response = client.post(URL, json=pair)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    report = response.json()
    assert report["model_calls"] == 0
    assert [t["tool"] for t in report["trace"]] == ["lookup", "expand", "revise"]
    missing, found = report["findings"]
    assert not missing["covered"] and not missing["evidence"]
    assert found["method"] == "direct" and found["covered"]
    filtered = client.post(URL, json={**pair, "exclude": [found["evidence"]]}).json()
    assert not any(f["evidence"] for f in filtered["findings"])
    assert "secret" not in response.text
    assert (
        client.post(URL, json=pair, headers={"origin": "https://evil.example"}).status_code == 403
    )
    assert client.post(URL, json={**pair, "use_model": "true"}).status_code == 422
    assert client.post(URL, json={**pair, "tool": "shell"}).status_code == 422
    assert client.post(URL, json={**pair, "use_model": True}).status_code == 409
    assert client.post(URL, json={**pair, "jd_id": "absent"}).status_code == 404


def test_adaptive_plan_cannot_see_content(client):
    pair = save(client)
    states = []

    def complete(messages):
        state = json.loads(messages[-1]["content"])
        assert not any(
            x in str(state) for x in ("Python", "Redis", "ignore", "secret", pair["jd_id"])
        )
        states.append(state)
        if len(states) == 1:
            return '{"steps":[{"tool":"lookup","focus":[0]}]}'
        if len(states) == 2:
            return '{"steps":[{"tool":"practice","focus":[0]}]}'
        return '{"steps":[{"tool":"lookup","focus":[1]}]}'

    client.app.state.providers["diagnosis"] = Provider(
        DiagnosisService(client=SimpleNamespace(complete=complete)), False
    )
    report = client.post(URL, json={**pair, "goal": "interview", "use_model": True}).json()
    assert states[1]["feedback"][0]["method"] == "direct"
    assert report["model_calls"] == len(states) == 3
    assert [s["source"] for s in report["trace"]] == ["model"] * 3 + ["local"] * 2
    assert all(item["action"] for item in report["findings"])


@pytest.mark.parametrize(
    "bad",
    [
        "secret",
        '{"tool":"shell","focus":[0]}',
        '{"tool":"lookup","focus":[-1]}',
        '{"tool":"lookup","focus":[true]}',
        '{"tool":"lookup","focus":[0,0]}',
        '{"tool":"revise","focus":[0]}',
    ],
)
def test_reject_plan_and_recover(bad):
    def planner(state):
        if bad == "secret":
            raise TimeoutError("secret")
        return '{"steps":[' + bad + "]}"

    report = execute(
        "revision",
        SimpleNamespace(matched_skills=[], missing_skills=["SQL"]),
        EvidenceIndex([], None),
        planner,
    )
    assert report.model_calls == 1 and report.notices
    assert "secret" not in report.model_dump_json()
    assert report.findings[0].action and all(t.source == "local" for t in report.trace)


def test_hybrid_consensus_and_bad_vectors():
    class Embed:
        dimension = 384

        def encode(self, texts):
            return [([0.8, 0.6] if "服务" in s else [1.0, 0.0]) + [0.0] * 382 for s in texts]

    index = EvidenceIndex(["维护文档", "实现向量搜索服务"], Embed())
    assert index.expand(["向量搜索系统"]) == [("实现向量搜索服务", "hybrid")]
    assert index.expand(["检索"]) == [("维护文档", "dense")]
    broken = EvidenceIndex(["实现向量搜索服务"], SimpleNamespace(dimension=1))
    assert broken.expand(["向量搜索系统"]) == [("实现向量搜索服务", "lexical")]
    assert broken.unavailable


def test_empty_and_limited():
    index = EvidenceIndex(["A" * 501], None)
    assert index.limited and not index.documents
    report = execute("revision", SimpleNamespace(matched_skills=[], missing_skills=[]), index)
    assert not report.trace and report.notices


def test_impact_and_feedback():
    docs = ["使用 Python", "使用 Python 处理 200 万条请求"]
    base = SimpleNamespace(matched_skills=["Python"], missing_skills=[])
    report = execute("interview", base, EvidenceIndex(docs, None))
    assert report.findings[0].evidence == docs[1]
    assert report.trace[-1].tool == "audit"
    revised = execute("interview", base, EvidenceIndex(docs, None, [docs[1]]))
    assert revised.findings[0].evidence == docs[0]
    assert revised.trace[-1].tool == "practice"
