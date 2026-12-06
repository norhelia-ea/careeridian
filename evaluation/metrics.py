"""Ranking metrics for the future comparison of Baseline / Enhanced Rules (simulated) / Real AI (Phase 3). Pure functions, no I/O, no network.
Relevance: graded 0-3 (see scenarios.json). 'Relevant' = relevance >= `threshold` (default 2). Candidates without a judgment count as 0."""
import math
from statistics import median


def _rel(ranked, rel, k):
    return [rel.get(c, 0) for c in ranked[:k]]


def precision_at_k(ranked, rel, k=5, threshold=2):
    return sum(1 for r in _rel(ranked, rel, k) if r >= threshold) / k


def recall_at_k(ranked, rel, k=5, threshold=2):
    total = sum(1 for r in rel.values() if r >= threshold)
    return 0.0 if total == 0 else sum(1 for r in _rel(ranked, rel, k) if r >= threshold) / total


def _dcg(gains):
    return sum((2 ** g - 1) / math.log2(i + 2) for i, g in enumerate(gains))


def ndcg_at_k(ranked, rel, k=5):
    ideal = _dcg(sorted(rel.values(), reverse=True)[:k])
    return 0.0 if ideal == 0 else _dcg(_rel(ranked, rel, k)) / ideal


def groundedness(explanation_claims, profile_texts):
    """Fraction of claims whose key terms all occur in the two profiles' own text. A cheap LEXICAL screen only: a human rubric
    (supported / partly / unsupported per claim) is the authoritative measure. claims = [[term, ...], ...]."""
    hay = " ".join(profile_texts).lower()
    ok = sum(1 for terms in explanation_claims if terms and all(t.lower() in hay for t in terms))
    return 1.0 if not explanation_claims else ok / len(explanation_claims)


def bookable(student_days, pro_days):
    return bool(set(student_days) & set(pro_days))


def summarize_latency(ms):
    s = sorted(ms)
    return {"n": len(s), "median_ms": median(s), "p95_ms": s[min(len(s) - 1, math.ceil(0.95 * len(s)) - 1)]} if s else {"n": 0}
