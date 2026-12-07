# Careeridian: final technical and cost summary

Basis: local prototype, branch `v3-phase3`, synthetic identities, temporary databases, model `claude-sonnet-5-5`. **O** = observed in a test or live run. **E** = estimate or assumption. Nothing here is customer validation.

## 1. Automated tests (O)
| Item | Result |
|---|---|
| Backend + frontend test suite | 206 tests pass (last full run before the final years-of-experience commit `1751706`) |
| TypeScript type check (`tsc`) | clean |
| Time-dependent tests | fixed to use the product's booking calendar (America/New_York) |

## 2. Live AI evaluation (O, synthetic, final run)
| Check | Result |
|---|---|
| Matching scenarios | 7 of 7 accepted from the live model; 0 constraint violations after server re-validation |
| Same top-1, Enhanced rules vs Live AI | 5 of 7 (see workbook, `Rankings_ABC`) |
| Coach scenarios | 3 of 3 accepted |
| Resume extraction, 7 resumes with AI | years correct 6 of 6 where ground truth exists; 0 invented organizations, 0 invented languages; 0 prompt-injection followed; contact data removed before the AI call |
| Scanned/unreadable resume | failed cleanly, no AI call |
| Run-to-run stability | the same inputs gave different AI orderings between two live runs (sheet `Run_Stability`); the Cached AI label keeps a shown result stable |
| Human ratings | **none exist**; blind sheets are ready but blank |

## 3. Cost and latency per feature (O for tokens/latency from the final run; cost is a token-count estimate at $2 / $10 per million input/output tokens, E)
| Feature | Calls | Avg input tok | Avg output tok | Avg latency | Avg cost | Run total |
|---|---|---|---|---|---|---|
| Matching re-rank (top 10 shown) | 7 | 2,138 | 964 | 7.3 s (range 4.9-8.6) | $0.0139 | $0.0974 |
| Coach questions | 3 | 1,307 | 437 | 3.9 s | $0.0070 | $0.0210 |
| Resume profile suggestions | 7 | 2,463 | 912 | 6.0 s | $0.0140 | $0.0983 |

Latency was measured by the harness on the backend. Latency seen in the hidden browser pane is unreliable and is not used.

**Spending reconciliation (E, confirm in the provider Console Usage page):** earlier evaluation $0.2127; profile rerun $0.0983; final matching + coach $0.1184; recorded browser-session calls about $0.136 plus a few later single calls (about $0.014 each, e.g. the Spanish professional onboarding). The first partial run was lost and its cost is not recorded. Order of magnitude: **well under $1 in total**, far below the $4.50 cap. Treat the Console figure as the true one.

**Per-user cost projection (E, assumption only):** if a student used 1 resume analysis, 3 re-ranks and 1 coach prompt, the model cost would be about $0.014 + 3 x $0.014 + $0.007 = **about $0.06**. This ignores caching, retries and failed calls and is not a business model.

## 4. Failures found and corrections (O)
| Failure | Cause | Correction |
|---|---|---|
| Years of experience over-estimated by about 1 year | year-only dates counted as full years | mid-year convention, union of intervals, "approximate" note; corrected references; live rerun 6 of 6 |
| Mobile live re-rank fell back with `limitations` error | model returned null for an optional field | tolerant validators; test; live rerun accepted |
| Output cut off at 1800 tokens | limit too low | raised to 3200 plus truncation detection |
| Spanish professional: functional area shown as "Other industries" | mapping only knew English words | bilingual mapping; verified live (Finance) |
| Contradictory AI status labels | wording | labels now: Baseline rules, Enhanced rules, Live AI, Rule-based fallback, Cached AI results |
| Tests failing near midnight | assumed UTC | use the booking calendar timezone |
| One early coach call rejected | cause not diagnosed | later runs accepted; fallback shows rule-based text |

## 5. What AI adds beyond deterministic rules (O where stated, otherwise not shown)
- Observed: written, profile-grounded reasons that mention both sides' goals and stated limits; resume text turned into editable suggestions; coach questions with a "why" per question.
- Observed: ordering differs from Enhanced rules on part of the scenarios (top-1 differed in 2 of 7).
- **Not shown:** that the AI order is better, more useful or more accepted. No blind human ratings and no real users yet.

## 6. Remaining limitations
See `10_Final_Limitations.md`.

## 7. Not validated commercially (E)
Willingness to pay, conversion, retention, two-sided liquidity, real acceptance rates, real session completion, support cost, and whether AI changes connection quality. Everything about pricing or revenue is assumption until a pilot.
