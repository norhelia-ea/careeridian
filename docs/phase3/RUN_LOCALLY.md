# Run locally (nothing here deploys or pushes anything)

1. `pip install -r backend/requirements.txt` (adds `anthropic`, `pypdf`, `python-docx`, `python-multipart`). Your existing database is untouched; new tables (`ai_usage`, `ai_cache`) are created additively on first start.
2. Put your key in the terminal **without pasting it into any chat**: `export ANTHROPIC_API_KEY=...` in the shell that starts the API, or add `ANTHROPIC_API_KEY=...` to a local `.env` (git-ignored). Variables already set in your shell are never overwritten by `.env`.
3. Check: `python3 -m backend.ai.smoke` makes **one** tiny call (≤ 40 output tokens, cost far below $0.001) and prints only status, model, tokens and cost.
4. Start as usual (`npm run api`, `npm run dev`). With a key, the resume card, "Re-rank with live AI" and "Generate with live AI" become available; without one they explain why and the rule-based features keep working. `GET /api/ai/status` shows what is available and the budget used.
5. Optional settings (all have safe defaults): `CAREERIDIAN_AI_MODEL`, `CAREERIDIAN_AI_ENABLED=0`, `CAREERIDIAN_AI_BUDGET_TOTAL_USD` (default 4.50, max 5.00), `CAREERIDIAN_AI_SHORTLIST`, `CAREERIDIAN_AI_TIMEOUT_S`.
Tests never use a key: `python3 -m pytest backend -q`.
