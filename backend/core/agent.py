"""Bounded, read-only, receding-horizon planning over confirmed data."""

from threading import BoundedSemaphore

from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.core.services import load_pair
from backend.schemas.agent import AgentRequest, AgentResult, Decision, Finding, Plan, Trace

_slots = BoundedSemaphore(2)
MAX_CALLS = 3


def task(item, interview, audit=False):
    skill = item.skill
    if audit:
        if interview:
            return f"你如何证明结果来自 {skill}？说明对照条件、测量口径和个人贡献，哪些因素可能影响结论？"
        return f"核对 {skill} 的实际贡献。写明基线、测量条件和可追溯结果，删除无法核实的因果判断。"
    if item.method == "direct":
        if interview:
            return f"在这段经历中为什么选择 {skill}？比较一个替代方案，再说明你如何验证结果。"
        return f"围绕 {skill} 写清你负责的环节、采取的行动和能核实的结果。保留原始指标口径。"
    if item.method:
        return (
            f"先核对这段经历是否真的用过 {skill}。若只涉及相邻技术，说明差异，不把它写成实战经验。"
        )
    if item.covered:
        return f"技能栏有 {skill}，但未定位到项目例证。准备一个能复现的最小案例，说明输入、实现和局限。"
    if interview:
        return f"如果被问到 {skill}，如何说明经验边界？举一个可迁移的例子，并提出验证方案。"
    return f"先不要添加 {skill}。选一个小任务实际使用它，留下可复现的步骤和结果后再补充。"


def choose(report, eligible, goal, planner):
    if planner and report.model_calls < MAX_CALLS:
        state = {
            "goal": goal,
            "eligible": eligible,
            "feedback": [
                {
                    "id": i,
                    "covered": f.covered,
                    "method": f.method,
                    "has_numbers": any(c.isdigit() for c in f.evidence or ""),
                }
                for i, f in enumerate(report.findings)
            ],
            "history": [step.model_dump() for step in report.trace],
        }
        report.model_calls += 1
        try:
            raw = planner(state)
            if len(raw) <= 4096:
                decision = Plan.model_validate_json(raw).steps[0]
                ids = set(decision.focus)
                if len(ids) == len(decision.focus) and ids.issubset(
                    eligible.get(decision.tool, [])
                ):
                    return decision, "model"
        except Exception:
            # Upstream exceptions and invalid model output may contain secrets.
            pass
        report.notices.append("模型不可用或计划未通过校验，剩余步骤改由本地执行。")
    tool = next(iter(eligible))
    return Decision(tool=tool, focus=eligible[tool]), "local"


def execute(goal, baseline, index, planner=None):
    interview = goal == "interview"
    covered = set(baseline.matched_skills)
    groups = [baseline.missing_skills, baseline.matched_skills]
    if interview:
        groups.reverse()
    targets = groups[0] + groups[1]
    report = AgentResult(
        total=len(targets),
        trace=[],
        model_calls=0,
        notices=[],
        findings=[Finding(skill=s, covered=s in covered) for s in targets[:5]],
    )
    if not targets:
        report.notices.append("岗位没有明确的技能要求，请先补充岗位关键词。")
        return report
    if index.limited:
        report.notices.append(
            "本次只检索前 64 条不超过 500 字的有效经历片段，未命中不代表没有相关经验。"
        )
    checked, expanded = set(), set()
    # Each accepted call advances at least one item by one stage. No repeat actions.
    for _ in range(3 * len(report.findings)):
        eligible = {}
        for i, item in enumerate(report.findings):
            if item.action:
                continue
            if i not in checked:
                tool = "lookup"
            elif not item.evidence and i not in expanded and index.documents:
                tool = "expand"
            else:
                tool = "practice" if interview else "revise"
                if item.method == "direct":
                    if any(c.isdigit() for c in item.evidence):
                        eligible.setdefault("audit", []).append(i)
                    else:
                        eligible.setdefault(tool, []).append(i)
                        tool = "audit"
            eligible.setdefault(tool, []).append(i)
        if not eligible:
            break
        decision, source = choose(report, eligible, goal, planner)
        if source == "local":
            planner = None
        items = [report.findings[i] for i in decision.focus]
        if decision.tool == "lookup":
            checked.update(decision.focus)
            for item in items:
                item.evidence, item.method = index.lookup(item.skill)
        elif decision.tool == "expand":
            expanded.update(decision.focus)
            results = index.expand([item.skill for item in items])
            for item, (doc, method) in zip(items, results, strict=True):
                item.evidence, item.method = doc, method
        else:
            for item in items:
                item.action = task(item, interview, decision.tool == "audit")
        report.trace.append(
            Trace(**decision.model_dump(), source=source, hits=sum(bool(f.evidence) for f in items))
        )
    if index.unavailable:
        report.notices.append("本地向量模型不可用，已保留词项检索结果。")
    return report


def run_agent(engine, providers, data: AgentRequest):
    if not _slots.acquire(blocking=False):
        raise HTTPException(429, "助手正在处理其他任务，请稍后再试。")
    try:
        with Session(engine) as session:
            resume, jd, mock = load_pair(session, data)
        jobs = providers["jobs"]
        if mock or jobs.is_mock:
            raise HTTPException(409, "请使用已确认的非演示简历和岗位。")
        if not all(
            callable(getattr(jobs.service, key, None))
            for key in ("keyword_match", "evidence_index")
        ):
            raise HTTPException(503, "当前岗位模块不支持证据检索。")
        if sum(map(len, resume.experience + resume.skills + jd.skills)) > 100000:
            raise HTTPException(422, "本次分析的技能和经历超过十万字，请精简后重试。")
        planner = None
        if data.use_model:
            diagnosis = providers["diagnosis"]
            planner = getattr(diagnosis.service, "plan", None)
            if diagnosis.is_mock or not callable(planner):
                raise HTTPException(409, "请配置诊断模型或关闭模型规划。")
        return execute(
            data.goal,
            jobs.service.keyword_match(resume, jd),
            jobs.service.evidence_index(resume, data.exclude),
            planner,
        )
    finally:
        _slots.release()
