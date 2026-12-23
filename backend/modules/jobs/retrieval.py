"""Rank experience clauses without changing confirmed keyword coverage."""

import math
import re
from collections import Counter

from .embedding import dot, encode_batches
from .evidence_filter import filter_clauses
from .keywords import ALIASES, normalized


def terms(text):
    result = set()
    for part in re.findall(r"[a-z0-9_]+[+#]*|[\u4e00-\u9fff]+", normalized(text)):
        if part.isascii():
            result.add(part)
        else:
            result.update(part[i : i + 2] for i in range(len(part) - 1))
    return result


def rank(scores, floor):
    """Reciprocal ranks with shared ranks for ties."""
    result = {}
    previous = None
    for position, i in enumerate(sorted(scores, key=scores.get, reverse=True), 1):
        value = scores[i]
        if value < floor:
            break
        if previous != value:
            place = position
            previous = value
        result[i] = 1 / (10 + place)
    return result


def specificity(text):
    """Prioritize concrete results, then descriptive clauses over bare skill lists."""
    return (
        bool(re.search(r"\d+(?:\.\d+)?\s*(?:%|ms\b|秒|万|条|倍|分钟|小时|次)", text, re.I)),
        min(60, len(text)),
    )


class EvidenceIndex:
    def __init__(self, experience, provider, exclude=()):
        self.provider = provider
        excluded = set(exclude)
        clauses = [s for s in dict.fromkeys(filter_clauses(experience).kept) if s not in excluded]
        self.limited = len(clauses) > 64 or any(len(s) > 500 for s in clauses)
        self.documents = [s for s in clauses if len(s) <= 500][:64]
        self.tokens = [terms(s) for s in self.documents]
        counts = Counter(token for doc in self.tokens for token in doc)
        self.weights = {t: math.log1p(len(self.documents) / n) for t, n in counts.items()}
        self.vectors = None
        self.unavailable = False

    def lookup(self, skill):
        key = normalized(skill)
        aliases = {key} | {a for a, label in ALIASES.items() if normalized(label) == key}
        pattern = re.compile(
            r"(?<![a-z0-9_])(?:" + "|".join(map(re.escape, sorted(aliases))) + r")(?![a-z0-9_+#])"
        )
        candidates = (doc for doc in self.documents if pattern.search(normalized(doc)))
        best = max(candidates, key=specificity, default=None)
        return (best, "direct") if best else (None, None)

    def expand(self, skills):
        if not self.documents:
            return [(None, None)] * len(skills)
        queries = [None] * len(skills)
        if self.provider and not self.unavailable:
            try:
                if self.vectors is None:
                    self.vectors = encode_batches(self.provider, self.documents)
                queries = encode_batches(self.provider, skills)
            except Exception:
                self.unavailable = True
        return [self.best(skill, query) for skill, query in zip(skills, queries, strict=True)]

    def best(self, skill, query):
        keys = terms(skill)

        def mass(tokens):
            return sum(self.weights.get(t, math.log1p(len(self.documents))) for t in sorted(tokens))

        lexical = rank(
            {i: mass(keys & doc) / (mass(keys) or 1) for i, doc in enumerate(self.tokens)}, 0.45
        )
        dense = rank(
            {
                i: dot(query, vector)
                for i, vector in enumerate(self.vectors or [])
                if query is not None
            },
            0.60,
        )
        candidates = lexical.keys() | dense.keys()
        if not candidates:
            return None, None
        best = max(candidates, key=lambda i: (lexical.get(i, 0) + dense.get(i, 0), -i))
        method = (
            "hybrid"
            if best in lexical and best in dense
            else "lexical"
            if best in lexical
            else "dense"
        )
        return self.documents[best], method
