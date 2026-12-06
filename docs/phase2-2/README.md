# Phase 2.2: Customer Experience & Onboarding Refinement

Branch `v3-phase2-2` (from `v3-phase2-1`, tag `phase2-1-review`). Local only: nothing pushed, deployed, or connected to a live AI. Phase 3 not started.

## What changed (summary)
| Area | Result |
|---|---|
| Account | Avatar/name dropdown (name, role, My Profile, Sign Out, language switch). Sign Out clears only the local session and returns to the public landing; all data stays. No "Account Settings" (it would not be functional). |
| Returning users | **Sign In** page: (1) profiles this browser already opened, (2) exact first-name lookup (optional last name). Registered people are never listed. |
| Demo | "Explore the demo" is a secondary text link. The demo picker and the demo dock list **only synthetic** people. |
| Landing | Required headline kept; new supporting copy; two-sided value section; six synthetic portraits with larger size, spacing and subtle connection lines; pillars and prototype disclosure kept; EN/ES. |
| Logo | Same supplied artwork. For dark surfaces the wordmark glyphs are recoloured white (same alpha, same shape; `careeridian-wordmark-light.png`), no tile. Source resolution is the supplied crop (339x48 wordmark, 193x193 icon); no higher-resolution asset was available. |
| Onboarding | One six-step flow for both roles: Introduction (name + role) → How to start → About you → Make it personal → Conversations → Review. Back/forward preserve values; progress is accurate; idempotent submit. |
| Resume path | Shown as "Coming soon · Not available yet". No upload control, no extraction, nothing collected. Single flag: `src/lib/capabilities.ts`. |
| Suggested topics | Deterministic, rule-based chips (`src/lib/suggestions.ts`), EN/ES labels. Never auto-saved; custom topics; case-insensitive duplicate protection; reused in profile editing. |
| Layout | Left panel 42% → 32% (with a step list instead of a stock photo), form column up to 48rem, two-column field groups, sticky action bar. |
| Wording | Professional "Which student interests would you like to meet?" → "Which fields would you like to connect with students in?" (it stores the same interest categories used by matching). |
| Instrumentation | 7 onboarding event types, whitelisted payload (counts/enums/durations), no free text, never attributed to synthetic identities. |

## Documents
`REQUIREMENTS.md` · `TEST_RESULTS.md` · `BEFORE_AFTER.md` (evidence + value hypotheses) · `DATA_PRESERVATION.md` · `LIMITATIONS.md` · `PHASE3_READINESS.md` · `RUN_LOCALLY.md`. Screenshots: `screenshots/phase2-2/{before,after}`.

## Decisions taken without explicit guidance
1. Sign In = device-remembered profiles + exact-name lookup. Chosen because the prompt forbids an unrestricted profile list and requires no production auth. It is convenience, not security (see LIMITATIONS).
2. Registered people stay in `/api/identities` and the bootstrap snapshot (existing tests and Phase 2.1 code depend on them) but the UI never lists them; the API itself is unchanged and still unauthenticated.
3. Students get a new `learn_topics` column (additive migration) so "topics" chips have a semantic home distinct from specialties, interest categories and networking objectives. It is not used by matching.
4. Professional price is chosen at onboarding (Free default / paid $1-200). Slot times are Eastern Time and the ET note is shown; the Phase 2.1 agreed-price protection is untouched.
5. Spanish covers the Phase 2.2 surfaces (landing, account menu, Sign In, onboarding, topic chips, suggestions). Older shared widgets (language picker, day/time picker, vocabulary cards, the other app pages) remain English.
6. Session language is stored in `careeridian-lang`; known profiles in `careeridian-known-v1` (id, first name, role only).
