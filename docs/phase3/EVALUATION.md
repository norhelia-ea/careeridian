# Evaluation methodology and status

**Status: harness built and run in MOCK mode only. No claim is made that live AI improves outcomes. That needs the live run and human ratings below.**

## What the harness does (`python3 -m tools.eval.run_eval`)
- Synthetic scenarios only (`tools/eval/scenarios.py`): 7 matching scenarios (stay in field, career change, complementary professional, language preference, constraints/eligibility, sparse profile, ties), 3 coach scenarios (career change, stay in field, **limited info**), 7 synthetic resumes (finance professional, international student, career-transition student, interdisciplinary professional, ambiguous dates, contact-heavy, malicious instructions) + 1 unreadable scanned PDF.
- Matching: A and B rankings come from the real `src/lib/matching.ts` (bundled with esbuild), C from the real API route, on the same profiles and candidate sets. Automatic metrics: constraint violations, top-1 / top-3 agreement of B and C, diversity of top-3 industries, tokens, latency, cost.
- Coach: rule-based vs AI questions; distinctness, overlap, profile-word grounding heuristic, promise flags, tokens, latency, cost.
- Profile builder: role/organization match, computed years vs expected, unsupported organizations/languages (string check against the resume), missing/ambiguous counts, injection-followed flag, number of contact items redacted, tokens, latency, cost.
- **Human evaluation:** `human_rating_sheet.csv` lists blinded outputs (labels X/Y/Z, method key in a separate file) with empty columns for relevance, goal alignment, mutual value, explanation accuracy and unsupported claims. Reviewers must be people, independent of the model (the same model must not be the sole judge). Ratings have not been collected.
- No claim of time saved is made: it has not been measured.

## Mock results (pipeline validation only, `evaluation/mock/`)
7/7 rankings accepted with 0 constraint violations, including the case where a previously requested professional was included by the sender and dropped by the server; 3/3 coach outputs accepted with 0 promise flags; profile extraction ran on 7 resumes plus the scanned PDF failing cleanly before any AI call. The "unsupported organizations/languages" counts in the profile table are artifacts of the mock returning one canned draft and must be ignored.

## How to run the live evaluation (needs your approval first)
`python3 -m tools.eval.run_eval --provider live --estimate-only` prints the plan. Worst-case cost for the full suite is about **$0.46** (matching 7 × $0.026, coach 3 × $0.012, profile 7 × $0.035; real cost is normally lower). Then, only when you decide:
`python3 -m tools.eval.run_eval --provider live --confirm-live --max-usd 0.50 --out docs/phase3/evaluation/live`
It uses a temporary database, stops when its own spend reaches `--max-usd`, and applies the same application budget caps.
