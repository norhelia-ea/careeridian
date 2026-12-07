# Seven-minute demonstration guide (Careeridian)

Prototype with **synthetic people**. Live AI is optional; every live step has a deterministic or cached alternative. Never present a cached result as newly generated.

## Before the presentation (10 minutes ahead)
```
cd ~/Documents/Careeridian
git log --oneline | head -1                 # confirm the final commit
python3 -m tools.make_demo_resumes          # synthetic résumés in /tmp/careeridian_demo_resumes
bash tools/live_demo.sh start               # web http://localhost:5191 · API http://127.0.0.1:8791 · temporary DB
curl -s http://127.0.0.1:8791/api/health    # liveAI should be true (key is read from .env by the API process only)
```
Browser: Chrome, window 1280 px wide, zoom 100%, one profile, notifications off, language English (switch to Spanish from the account menu for the Spanish segment). Do a dry run the day before: it spends about USD 0.05–0.10 of live AI.
Initial state: temporary database freshly seeded (60 synthetic profiles). Do not use your own résumé or photo on screen.

## Identities (synthetic)
Student demo identity: Mateo (Account menu → demo identity). Professional: Emily Carter (Data Analyst, Healthcare, free) and Sarah (Availability page). New student to create live: any fictional name, resume `Mei_Test_student.pdf`.

## Timeline
| Time | What you say / show | Live API? |
|---|---|---|
| 0:00–0:45 | Problem: international students need a warm path to a first coffee chat; professionals want to help on their terms. Two-sided marketplace; AI proposes, software validates, human reviews, user decides. | none |
| 0:45–1:30 | Student onboarding: "Build from my resume", intent, consent, upload synthetic résumé | **Live** (~7 s). Alternative: pre-run once so it is cached (say "cached") |
| 1:30–2:00 | Human review: tick only what you want; student status is not shown as a job; "Use selected in my profile"; Review step lists everything saved | none |
| 2:00–2:50 | Discover with Enhanced Rules (rule-based, no AI) then "Re-rank with live AI": explanation uses prior experience, shows a limitation; relevance rating is only an ordering aid | **Live** (~8 s) or **cached** (label says Cached) |
| 2:50–3:25 | Connect → sign in as the professional → Accept → "You're connected" (nothing is sent outside the app) | none |
| 3:25–3:45 | Book a coffee chat: free stays free; paid is a prototype booking, no payment processed. Then Conversation Coach (3 grounded questions) | Coach **live** (~4 s) or cached |
| 3:45–4:30 | What broke and was corrected: truncated résumé answer (budget), student status as job, date erased by the privacy filter, rank position after skipping. Show ROOT_CAUSES table | none |
| 4:30–7:00 | AI value vs a plain filter (rank changed in 1–2 of 9 synthetic scenarios, 0 constraint violations); limits (no human ratings yet, no real customers, authentication is demo-only); business implications and pilot requirements; defense questions | none |

## If live AI is unavailable
Skip the live labels and use: Enhanced Rules ordering and its rule-based explanation; Coach in rule-based mode ("Rule-based, not live AI"); show the saved screenshots 07 and 09 (labelled REAL AI, historical). Say clearly that these are recordings of earlier live runs.

## Recovery
- Page blank/API down: `bash tools/live_demo.sh status`, then `bash tools/live_demo.sh api-restart`.
- Resume upload fails: use `Mei_Test_student.pdf`; the unreadable scan `scanned_unreadable.pdf` demonstrates the safe error (no AI call).
- Everything broken: `bash tools/live_demo.sh stop && bash tools/live_demo.sh start` (resets the temporary demo database only).

## Do not say
The app sends messages; payments happen; AI is better than rules (it changed the top result in 1–2 of 9 synthetic scenarios and quality is unrated); the rating is a probability or compatibility; customers validated demand.

## Shutdown
```
bash tools/live_demo.sh stop      # stops only what it started
rm -f /tmp/careeridian_live_api.log /tmp/careeridian_live_demo.db
```
After the presentation, revoke the API key `norhe-api-key` in the provider console and delete `.env` if you no longer need live AI.
