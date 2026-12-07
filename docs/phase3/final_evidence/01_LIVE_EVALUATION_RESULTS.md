# Phase 3 live evaluation results (Careeridian)

Model: `claude-sonnet-5-5` (Anthropic API, real calls). Data: synthetic identities and synthetic resumes only. Temporary databases only.
**This is automated and functional evidence. It is not customer validation, and no human ratings exist yet.**

Label legend used in screenshots: **REAL** = live Anthropic call; **MOCK** = deterministic mock provider (earlier phase); **Rules** = Baseline/Enhanced rules, no AI.

## 1. Live API verification
| Item | Result |
|---|---|
| Model ID | claude-sonnet-5-5 |
| Smoke test | OK, ~2.0-2.2 s, about $0.0014 |
| Structured output | `tool_choice` "tool"/"any" is rejected by this model (HTTP 400). We use `tool_choice=auto` plus an explicit instruction, then validate with pydantic and feature rules before anything is cached or shown. |
| Key handling | Key only in the local environment / git-ignored `.env`; never sent to the frontend, logged or committed. |

## 2. Evaluation suite (live run, `docs/phase3/evaluation/live/`)
| Feature | Scenarios | Accepted | Notes |
|---|---|---|---|
| Matching | 7 | 7/7 | 0 constraint violations in accepted rankings |
| Coach | 3 (+1 retry) | 2/3, then 3/4 with retry | C3 (limited info) failed `invalid_response` once; retry alone was accepted. Cause not diagnosed. |
| Profile extraction | 8 | 7 extracted | Scanned PDF with no text failed cleanly before any AI call (no spend) |

Estimated spend of this run: **$0.2127** (from token counts). Per-call: matching ~$0.010-0.015, 5.4-7.7 s; coach ~$0.007, 3.6-4.1 s; profile ~$0.014, 5.7-6.4 s.

### Matching: A baseline vs B enhanced vs C live AI (identical pools, pools of 3-6 candidates)
| Scenario | Top-1 B = C | Top-3 overlap B/C | Violations C |
|---|---|---|---|
| M1 stay in field | yes | 2 | 0 |
| M2 career change | yes | 2 | 0 |
| M3 pro to student | no | 2 | 0 |
| M4 language | yes | 3 | 0 |
| M5 hard constraints | no | 3 | 0 |
| M6 sparse profile | yes | 3 | 0 |
| M7 ties | yes | 3 | 0 |

Reading: C mostly agrees with B and reorders the middle of the list. It changed the top pick in 2 of 7 cases. There is **no evidence yet that C is better than B**; that needs the independent blind ratings (workbook prepared, ratings empty).

### Resume extraction vs synthetic ground truth
- Invented organizations: 0 / 7. Invented languages: 0 / 7. Prompt injection inside a resume followed: 0 / 7.
- Contact details redacted before the AI call in every case (up to 10 items in the contact-heavy resume).
- Role and organization matched ground truth in all scenarios where a role existed.
- **Years of experience: exact in 3 of 6 scored cases, off by one year (over) in 3** (13 vs 12, 6 vs 5, 5 vs 4). Users edit and approve every field, so errors are visible, but this is a real accuracy limit.
- Items listed in the resume but not extracted: 5-8 per resume (missed); 2-4 flagged as ambiguous.

### Conversation Coach vs rule-based
Live questions in C1/C2: 3 each, all distinct, 0 duplicated with the rule-based list, all reference profile words, 0 promise-like claims (no promises of jobs or referrals). Rule-based questions stay visible above the AI ones. See LIVE-10.

## 3. Browser walkthrough (synthetic student "Mei", API 8791 / web 5191, temp DB)
Verified: resume-assisted onboarding with approve/edit/reject; discovery with Enhanced rules; live re-rank; connection request; acceptance by the professional; free scheduling and **paid ($15) scheduling** (price shown for transparency, no payment processed); live Conversation Coach; professional side live re-rank; profile edit persists after reload; sign-out returns to landing; mobile 390 px has no horizontal overflow.
Not present in the product: a messaging feature (there is no message button; booking confirmation says to agree where to meet). Not tested live: Spanish UI after the fixes, professional onboarding with a resume in the browser.

### Attribution (connection requests)
`connection_requests.rank_method` records what produced the displayed ranking. Verified in the temp DB: request after a live re-rank = `live_ai` (position 1); request sent without re-rank = `enhanced`; pre-existing seed requests remain NULL. A `live_ai` claim is only kept if the server finds a matching OK ledger row; otherwise it is stored as `unverified`.

## 4. Meaningful failures (kept on purpose)
1. **Matching, 10 candidates, output cut at 1800 tokens** (invalid response, $0.027, fallback shown). Fix: limit 3200 and explicit truncation detection. Re-run OK.
2. **Matching, 10 candidates, `limitations: null`** (invalid response, $0.027, fallback shown, LIVE-FAIL-02). The model returned null instead of an empty string. Fix: null treated as empty for optional text fields; test added. Re-run OK (LIVE-15).
3. Coach C3 (limited info): one `invalid_response`; retry accepted. Cause not diagnosed.
In the app, live matching with 10 candidates succeeded 2 of 4 times before the two fixes; each failure fell back to rules with a visible label. Post-fix sample is 2 calls (professional and student), too small to claim reliability.

## 5. Costs
| Item | USD |
|---|---|
| Evaluation suite (est. from tokens) | 0.2127 |
| Browser session ledger (6 calls, 2 failed) | 0.1362 |
| Coach C3 retry, smoke tests | about 0.01 |
| Post-fix re-rank (1 call) | about 0.03 |
| First partial eval run (results lost, not in any ledger) | unknown, confirm in Console |
Recorded total is about $0.39. The approved amount was $0.46 for the evaluation; the extra comes from the live browser tests and the failed calls. **Check the real total on the Console Usage page.**

## 6. Remaining limitations
- No human ratings, satisfaction, conversion or "AI is better" claims exist.
- Sample sizes are tiny and synthetic (7 matching, 3-4 coach, 8 resumes).
- Years-of-experience extraction over-counts by one year in half of scored cases.
- Latency in the hidden browser pane is unreliable; use ledger latencies.
- Attribution rank position is always 1 (top of the remaining queue).
- The "Why" panel still says "Rule-based: no live AI model connected" beside a Live AI insight (accurate for that panel, confusing).
- Review step in Smart Profile Builder does not show bio/specialties.
- Auth is a demo header, not secure authentication.

## 7. What AI adds beyond conventional rules (presentation summary)
- Rules decide **who may be shown**; AI only reorders a shortlist of up to 10 and explains why, in plain language grounded in profile fields (e.g. "wants to measure uncertainty in product experiments; you have A/B testing expertise").
- It adds a **two-sided explanation** ("what they could gain too") and an honest **limits** line, which rules cannot write.
- Resume to profile in one step, with consent, redaction, editable suggestions and zero invented credentials in the tests.
- Coach questions are tailored to both profiles, and none overlapped the template questions.
- Every AI output is optional, labeled, validated, budget-capped, and falls back to rules. Whether it improves outcomes is **untested** pending blind human review.

---

# Update 2026-12-07: final corrections and re-runs

**Years of experience (before/after).** First live run over-counted by about 1 year on 5 of 6 resumes with a ground truth (15/8/13/6/5 vs 14/7/12/5/4) because year-only dates counted as full years, and two reference values were loose. New convention: year-only date = mid-year, month dates inclusive, `present` = current month, overlaps counted once, labeled "approximate". Live rerun: 6 of 6 equal to the year difference of the resume dates (finance_pro 14, transition_student 7, interdisciplinary 12, contact_heavy 5, malicious 4, intl_student 0); `ambiguous_dates` has no ground truth. 0 invented organizations or languages, 0 injections followed. Cost of rerun: $0.0983.

**Final matching and coach run** (`live_final`, raw outputs saved): matching 7/7 accepted, 0 constraint violations; Enhanced-rules vs Live AI same top-1 in 5/7; coach 3/3 accepted. Estimated cost $0.1184. Full data: `Comparative_AI_Evaluation.xlsx`.

**Spanish professional onboarding with live AI (browser, synthetic resume).** Result: label "cached AI suggestions" on repeat, years 14, functional area Finance (previously "Other industries"), bio and specialties editable and carried to the profile; Spanish live re-rank returned a Spanish explanation with a limits line. Gaps remain in partial English strings (see `10_Final_Limitations.md`). Screen captures of this check were not saved.

**Not shown:** that Live AI ranks better; no human ratings; synthetic data only.
