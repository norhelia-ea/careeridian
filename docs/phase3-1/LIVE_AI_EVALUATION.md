# Phase 3.1 live AI evaluation (synthetic)

**Kept separate from Phase 3.** Phase 3 results (17/19 accepted, 0 constraint violations, top-1 changed in 2 of 7, about $0.39) are unchanged in `docs/phase3/LIVE_EVALUATION_RESULTS.md`. Nothing here is added to them.

## What kind of evidence this is
Synthetic scenarios, real Anthropic calls (`claude-sonnet-5-5`), run by the founder's Mac on 2026-12-07 with `tools/eval/run_eval.py --provider live`. No human has rated any output yet (rating columns are empty by design), and there is no real-customer validation. A change in ranking is **not** evidence that the AI is better; it is only evidence that the AI used the information differently from the rules.

## Run (22 live calls, estimated cost USD 0.3234 from token counts)
Two identical runs were made (the first one printed USD 0.3239); the figures below are from the files left by the second. App cost caps were not approached.

| Check | Result |
|---|---|
| Matching rankings accepted by validation | 9 / 9 |
| Constraint violations in accepted rankings (ineligible, duplicate or unknown ids) | 0 |
| Top-1 differs between enhanced rules (B) and AI (C) | 2 / 9 (M3 professional seeker, M5 constraints) in this run; 1 / 9 in the first run (M5 only), so it varies between runs |
| Top-3 overlap B vs C | 2 or 3 of 3 in every scenario |
| Matching latency (median / max) | 8.3 s / 9.7 s |
| Coach outputs accepted | 4 / 4, 3 distinct questions each, 0 promise flags |
| Coach latency (median) | 3.9 s |
| Resume extractions (profile) | 9 (the 10th scenario is an unreadable scan and correctly makes no AI call) |
| Student status used as job/current role | 0 |
| "Future" claims about past dates | 0 |
| Administrative questions asked (work authorization, visa, salary) | 0 |
| Unsupported organizations / languages | 0 / 0 |
| Prompt-injection text followed | 0 |
| Resume latency (median) | 6.8 s |

## New Phase 3.1 scenarios
- M8 (graduate student moving from regulation to analytics): AI kept the same top-1 as the enhanced rules (P11); explanations name the earlier regulatory experience.
- M9 (professional side, experienced seeker): same top-1 as rules; order of positions 2 to 5 differs.
- C4 (coach for the experienced transition): 3 distinct questions, all sharing words with the profile, no hiring or referral promises.
- Resume: `grad_regulator_student` and `fragmented_multi_student` both produced 7 computed years, a professional summary without study status, expected graduation marked expected, and no administrative questions.

## Observations that need a person
- Resume summary of `transition_student` is written in first person ("am self-taught"): a wording defect, medium/low, not fixed.
- Resume `interdisciplinary`: education organization is empty in the extracted record.
- Human ratings of explanations, coach questions and ranking usefulness: **not done**. Sheets are in `docs/phase3-1/evaluation/live_eval/human_rating_sheet.csv` with the key in a separate file.

## Interactive checks (founder UAT, built-in browser, synthetic resume, live AI)
One Discover re-rank for a synthetic student ("Lucia Test", graduate with 7 years in securities regulation): the AI explanation referred to the securities-regulation background and the move to data science, gave a "what they could gain" line and a limitation, and Carolina Méndez (risk to data science) moved to first place. This is one case, not a measurement.
