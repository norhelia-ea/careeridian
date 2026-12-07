# Careeridian demo recording guide (7 minutes)

All identities are **synthetic**. No personal data, no credentials in this guide. Mark every screen **REAL** (live AI) or **RULES** (no AI) when you narrate. Do not say "customers" or "users validated": this is a prototype tested with synthetic profiles.

## 0. Before recording (once)
1. Terminal (your computer): `cd ~/Documents/Careeridian`
2. Synthetic resumes: `python3 -m tools.make_demo_resumes` (writes to `/tmp/careeridian_demo_resumes`; fictional people only).
3. Start a **separate** instance with a **temporary database** (your real data is never touched):
   `bash tools/live_demo.sh start`  then open `http://localhost:5191`.
   Warning: `start` wipes the *temporary* demo database each time. Run it **before** the rehearsal, not between rehearsal and recording.
4. The AI key stays in your computer's environment or the git-ignored `.env`. Never show the terminal environment or the `.env` file on camera.
5. Rehearse the whole path once. Results of identical AI calls are then **cached** ("Cached AI" label, no cost) and make the recording faster and safer.
6. When finished: `bash tools/live_demo.sh stop`. After the project, delete `.env` and the API key in the provider console.

## 1. Recommended identities
| Role | Name | Why |
|---|---|---|
| Student (new, resume-assisted) | **Mei Test** (use `Mei_Test_student.pdf`) | International student, Mandarin and English, internship and projects; clear intent "Explore career paths" |
| Professional (seeded, free) | **Lucía Fernández** | Marketing analytics director; free option |
| Professional (seeded, paid) | **David Kim** | Product analytics lead; shows the **$15** option (price shown only, no payment) |
| Professional (new, resume-assisted, Spanish) | **Alex Rivera Test** (use `Alex_Rivera_Test_professional.pdf`) | Risk manager; tests Spanish and live suggestions |

## 2. Sequence and timing
| Time | Step | What to do | What you should see | Screen to capture |
|---|---|---|---|---|
| 0:00 to 0:40 | Problem and landing | Show landing in English, then toggle ES | Two-sided landing; the disclosure line about AI and resumes | `landing_en`, `landing_es` |
| 0:40 to 1:50 | Resume-assisted onboarding (student) | Create profile as student Mei Test, choose "from my resume", pick an intent, tick the consent box, upload `Mei_Test_student.pdf`, press analyze | Label "Live AI suggestions"; found-in-resume facts; editable bio; specialties; "Not found in your resume"; nothing saved yet. Edit the bio, un-select one suggestion, apply | `onb_consent`, `onb_ai_review` |
| 1:50 to 3:00 | AI matching | Discover shows **Enhanced rules** first (RULES). Press **Re-rank with live AI** | Label **Live AI**; an insight with evidence, "What they could gain too", **Limits**, and a relevance rating that is *not* a probability | `discover_rules`, `discover_live_ai` |
| 3:00 to 3:40 | Mutual connection | Press Let's connect. Switch identity to the professional (account menu, Sign Out, then Sign In with the device profile), open Requests, Accept | "It's a match" for both sides; request records which method ranked it (live_ai) | `requests_pro`, `match_moment` |
| 3:40 to 4:40 | Free and paid booking | As the student open My Connections. Book **Lucía** (free). Then connect with **David Kim** and book ($15) | Scheduling modal in Eastern Time; the **$15** line says "No payment is processed in this prototype" | `schedule_free`, `schedule_paid`, `booking_confirmed` |
| 4:40 to 5:30 | Conversation Coach | Coffee Chats, open a chat, press generate | Rule-based questions stay on top; the **Live AI** block adds a goal, three grounded questions with "Why", and a possible opening. No promise of jobs or referrals | `coach_live_ai` |
| 5:30 to 6:30 | One meaningful failure and its safeguard | See section 3 | Clear message, **Rule-based fallback** label, nothing broken, no charge | `fail_scanned`, `fail_recorded` |
| 6:30 to 7:00 | Evidence | Show the evaluation workbook and the cost table | What was observed vs not validated | workbook screenshot |

Optional bonus (if time is left): professional onboarding in **Spanish** with `Alex_Rivera_Test_professional.pdf`: years should read **14**, bio and specialties editable.

## 3. The failure to show
- **Reproducible on camera (no AI call, no cost):** in resume onboarding upload `scanned_unreadable.pdf`. Expected: a clear error that the file has no readable text, with the option "build my profile manually". No AI call is made.
- **A real failure we recorded (screenshot):** `A18_REAL_mobile_rerank_fallback_failure.jpg`. During live testing the AI returned `null` in an optional field; the validator rejected the whole answer, the app showed **Rule-based fallback** with an honest message, and we fixed the validator and added a test. This is the story: *AI output is never trusted; deterministic code decides who is shown, validates, and falls back.* This failure cannot be reproduced anymore because it was fixed.

## 4. Expected behavior and fallback plan if the API fails while recording
| Situation | What the product does | What you say / do |
|---|---|---|
| Provider slow or error | Message "The AI is not available right now" or "returned something we could not safely use"; **Rule-based fallback** label; the rules ranking stays | Say it is the safeguard working. Continue with the rules view. Do not retry more than once |
| Result already cached | Label **Cached AI**, instant | Say it is a cached result of the same inputs |
| Budget cap reached | Calls are blocked; rules continue | Say this is the cost guard; show the cost table instead |
| API down for the whole session | All AI buttons fall back; manual onboarding and rules matching still work | Use the **recorded screenshots** `A14_REAL`, `A15_REAL`, `A16_REAL` and say clearly they are recordings of earlier live runs |
Never describe a MOCK screen as live. MOCK screens are labeled MOCK in the file name.

## 5. Safety checklist before pressing record
- Browser shows `localhost:5191` only; no other tabs; no terminal visible.
- The student and professional names are the synthetic ones above.
- No `.env`, no environment output, no API console on screen.
- Say once: "synthetic profiles; this is prototype evidence, not customer validation."
