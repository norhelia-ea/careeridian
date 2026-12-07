# Demo guide (Phase 3.1)

Start: `cd ~/Documents/Careeridian && bash tools/live_demo.sh start` → http://localhost:5191 (temporary DB, real key read by the API from the environment/.env). Stop: `bash tools/live_demo.sh stop`. After backend changes: `bash tools/live_demo.sh api-restart`.

| Step | What to show | Live AI or not |
|---|---|---|
| 1 | Landing, "Create your profile" → student | no AI |
| 2 | "Build from my resume": intent + consent + synthetic resume (generate with `python3 -m tools.make_demo_resumes`, written to `/tmp/careeridian_demo_resumes`) | **live** (≈ 7 s) the first time, **cached** if repeated |
| 3 | Review suggestions, tick what to use, "Use selected in my profile" | no AI |
| 4 | Steps 3–6 and "Create my profile" | no AI |
| 5 | Discover (rules), then "Re-rank with live AI" | **live** (≈ 8 s), cached on repeat |
| 6 | Connect with the top person; sign in as that professional (Account → demo identity) and accept | no AI |
| 7 | Coffee Chats → Conversation Coach | **live** (≈ 4 s), cached on repeat |
| 8 | Book a slot (free stays free; paid is a prototype booking, not a transaction) | no AI |

Do **not** say: the app sends messages; the AI "is better" than rules; the rating is a probability or compatibility; real payments happen. Say: prototype, synthetic people, AI only reorders and explains, never contacts anyone.
Use a **synthetic** resume on screen, not a personal one. Keep the budget in mind (app cap USD 4.50).
