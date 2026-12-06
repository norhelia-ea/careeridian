# Limitations and requirements not completed

- **No live validation yet.** All AI behavior was tested with mocks; real model quality, real latency, real token use and real provider error classes are unverified. Cost figures for live use are estimates (worst case) from prices in Anthropic docs.
- **No human evaluation** and therefore no evidence yet that C (live AI) beats A or B, or that the profile builder saves time or improves profiles.
- **Analytics:** onboarding/resume events and the AI ledger exist; attributing connection requests/acceptances to a Live-AI-ordered list is **not** tracked (existing events only know baseline/enhanced). The ledger records matching/coach calls per user.
- **Redaction is pattern-based**: unusual address/ID formats or personal details in free text can pass through; the user is told contact data is "removed first", not guaranteed.
- **Years of experience** treat year-only dates as whole years and ignore undated roles (reported to the user, editable).
- **Resumes:** English/Spanish text PDFs and DOCX only in practice; scanned documents and OCR are out of scope; a very long resume is truncated to 16,000 characters (the user is not yet shown a truncation warning in the UI although the API reports it).
- **Matching shortlist** limits C to the top ≤10 people of the rule-based list; someone ranked 11th by B can never be promoted by C in that session. Documented trade-off for cost.
- **Mock labeling:** screenshots prefixed `MOCK-` come from a mocked provider but show the product's "Live AI" labels, as designed; they are not evidence of model output. `REAL-` screenshots show the real no-key state.
- **Identity** is still demo identity (`X-User-Id`), not secure authentication. This remains a local academic prototype.
- Not done: no push, deployment or production migration (as instructed); real-database migration (new tables, `learn_topics`, `registration_keys`) applies when you next start the API against your database; the real DB was not modified by Phase 3 work.
- **Pre-registration endpoints are unauthenticated** (a person has no account yet): `/api/ai/resume/upload` and `/api/ai/profile/suggest` can be called by anyone who can reach the local API. Spend is bounded only by the application budget caps; there is no per-client rate limit. Fine for a local prototype, not for any shared deployment.
