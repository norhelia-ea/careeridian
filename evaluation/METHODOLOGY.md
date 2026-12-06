# Circl. AI evaluation: scenarios and methodology (prepared in Phase 2, NOT yet run)

**Status: no algorithm has been run against these scenarios and no AI result exists. All relevance labels are PROVISIONAL until an independent human reviews them.**

## Conditions to compare
1. **Baseline Matching** (src/lib/matching.ts, mode `baseline`).
2. **Enhanced Rules (simulated)** (mode `enhanced`): weighted local rules; not a language model. Weights are unchanged in Phase 2 so results stay reproducible.
3. **Real AI Matching**: Phase 3, behind the `MatchingProvider` interface. Not implemented. `specialties` are available to it through `toProviderProfile()` (src/lib/aiProvider.ts) but are not used by conditions 1 and 2.

## Scenarios (`scenarios.json`, built by `build_scenarios.py`)
19 scenarios, 114 judged (query, candidate) pairs over the 60 synthetic profiles, both directions (student→professional E01–E11, E13, E19; professional→student E12, E14–E18). Categories: direct professional alignment, semantic alignment with different wording, career transitions, complementary expertise, similar industry but incompatible objectives, preferred-language compatibility, preferred language unavailable for the topic, availability conflict, broad/ambiguous goals, sparse profile, AI marketing and consumer insights, international career exploration, low-relevance candidates.

Each scenario has a rationale and, per candidate, a graded relevance (3 strong, 2 partial/complementary, 1 weak, 0 none) with **evidence quoted from the profiles**, written before any algorithm run. "Relevant" for precision/recall means relevance ≥ 2. Unlisted candidates count as 0 (pooled judgments: the 6 candidates per scenario were chosen to include the obvious matches and deliberate distractors, so a recall figure is relative to this pool, not to all 20/40 profiles).

**Honest gaps.** (a) Every synthetic profile speaks English, so a literal "no shared language" case cannot occur; E07 tests the closest variant (preferred language not offered by on-topic professionals). A true case needs a new synthetic profile. (b) All professionals are available weekdays only; E08 uses a weekend-only student, so bookability is 0 for every candidate by construction. (c) One annotator (the author) wrote all labels; inter-rater agreement is unmeasured.

**Rules.** Labels, scenario ids and expected rankings are never inputs to matching or to explanations. They are not read by app code (a test asserts this). No registered user (`u-…`) appears in any scenario, and nothing is hard-coded for any specific person.

## Metrics (`metrics.py`, pure functions, unit-tested)
- **Precision@5**: relevant results in the top 5 / 5.
- **Recall@5**: relevant results in the top 5 / all relevant (≥2) judged candidates for that query.
- **NDCG@5**: graded gain 2^rel − 1, log2 discount, normalised by the ideal ordering of the judged pool.
- **Explanation groundedness**: share of explanation claims supported by the two profiles' own text. Authoritative measure = human rubric (supported / partly / unsupported per claim). `groundedness()` is only a lexical pre-screen.
- **User-rated relevance**: 1–5 rating per shown candidate from real participants (`eval_user_ratings`).
- **Latency**: per run in ms; report median and p95 (`summarize_latency`).
- **API cost**: recorded in USD only when a live provider exists (Phase 3); NULL otherwise, never estimated.
- **Bookability** (extra): share of top-5 with a student/professional day overlap, reported separately from relevance.

## Record separation (`results_schema.sql`)
A separate results store, created only when a comparison is actually run. Each `eval_runs` row = one algorithm answering one query: `user_id`, `role`, `session_id`, `algorithm`, `algorithm_version`, `created_at`, `latency_ms`, `api_cost_usd`. Rankings and user ratings reference the run. This is distinct from the in-app `evaluation_events` log (which records per-user/per-mode behaviour such as views and requests).

## Procedure for the future comparison
1. Freeze algorithm versions (hash of weights file / model id + prompt version).
2. Have a second person re-label a sample of scenarios independently; compute agreement; resolve and change status from `provisional`.
3. Run every scenario under every condition, same candidate pool, same order of presentation; store runs.
4. Compute metrics per scenario, per category and per direction; report medians with the raw table, not just means (n=19).
5. Collect user ratings and groundedness rubric scores blind to the algorithm where possible.
6. Do not interpret differences as significant with this sample size.
