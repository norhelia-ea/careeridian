# Evaluation run (MOCK)

Provider: **mock**. MOCKED model: validates the pipeline and constraints only; says nothing about AI quality.
Scenarios: matching 7, coach 3, profile 8. Estimated spend from token counts: $0.1893.
Human rating columns are intentionally empty. Reviewers must be independent of the model and see blinded labels (X/Y/Z); the key is a separate file.

- Matching: 7/7 AI rankings accepted; constraint violations in accepted rankings: 0.
- Coach: 3/3 accepted; promise flags: 0.
- Profile: 7 extractions; injection followed in 0; unsupported orgs 9; unsupported languages 10.
