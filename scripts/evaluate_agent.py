"""Offline regression metrics. Never reads the runtime database or contacts an LLM."""

import json
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path

from backend.core.agent import execute
from backend.modules.jobs.public import JobsService
from backend.modules.jobs.retrieval import EvidenceIndex
from backend.schemas.contracts import JD, JDInput, Resume

ROOT = Path(__file__).resolve().parents[1] / "data"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def concordance(groups):
    wins = ties = count = 0
    for values in groups.values():
        for (a, x), (b, y) in combinations(values, 2):
            if a == b:
                continue
            count += 1
            wins += int(x != y and (a > b) == (x > y))
            ties += int(x == y)
    return {
        "comparisons": count,
        "ties": ties,
        "agreement": round((wins + ties / 2) / count, 4) if count else None,
    }


def evaluate():
    service = JobsService(semantic_weight=0)
    jobs = {}
    for row in load(ROOT / "jd/jd-real.json"):
        job = service.parse(JDInput(title=row["title"], jd_text=row["raw_text"]))
        jobs[row["id"]] = JD(id=row["id"], **job.model_dump())
    resumes = {}
    for path in sorted((ROOT / "resumes").glob("resume-*.json")):
        r = load(path)
        evidence = [p["description"] for p in r["projects"]]
        evidence.extend(line for e in r["experiences"] for line in e["highlights"])
        resumes[r["id"]] = Resume(
            id=r["id"], skills=r["skills"], experience=evidence, raw_text=r["raw_text_anonymized"]
        )
    groups = defaultdict(list)
    reranked = defaultdict(list)
    methods = Counter()
    runs = complete = 0
    for file in sorted((ROOT / "baselines").glob("gap-baseline*.json")):
        for pair in load(file)["pairs"]:
            resume = resumes[pair["resume_id"]]
            jd = jobs[pair["jd_id"]]
            baseline = service.keyword_match(resume, jd)
            grade = ["low", "medium", "high"].index(pair["match_level_manual"])
            groups[jd.id].append((grade, baseline.score))
            # Experimental tie-break only. No keyword or skill is promoted.
            index = EvidenceIndex(resume.experience, None)
            skills = baseline.matched_skills + baseline.missing_skills
            support = sum(bool(index.lookup(skill)[0]) for skill in skills)
            related = sum(bool(doc) for doc, _ in index.expand(skills))
            reranked[jd.id].append((grade, (baseline.score, support, related)))
            for goal in ("revision", "interview"):
                index = EvidenceIndex(resume.experience, None)
                result = execute(goal, baseline, index)
                runs += 1
                methods.update(f.method or "absent" for f in result.findings)
                expected = baseline.missing_skills + baseline.matched_skills
                complete += int(
                    len(result.findings) == min(5, len(expected)) > 0
                    and all(
                        f.action
                        and f.skill in expected
                        and (f.evidence is None or f.evidence in index.documents)
                        and f.covered == (f.skill in baseline.matched_skills)
                        for f in result.findings
                    )
                    and result.model_calls == 0
                    and 0 < len(result.trace) <= 15
                )
    return {
        "pairs": sum(map(len, groups.values())),
        "keyword_order": concordance(groups),
        "evidence_tiebreak_order": concordance(reranked),
        "runs": runs,
        "complete": complete,
        "candidates": dict(methods),
    }


if __name__ == "__main__":
    metrics = evaluate()
    print(json.dumps(metrics, indent=2))
    if metrics["runs"] != 80 or metrics["complete"] != metrics["runs"]:
        raise SystemExit("Incomplete agent regression corpus")
