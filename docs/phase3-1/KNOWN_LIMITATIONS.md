# Known limitations after Phase 3.1

Severity is the author's judgement for a class presentation and a founder demo; not a security audit.

## Critical
None known.

## High
- **No messaging.** The app has no message exchange between matched people; "Exchange messages" in the journey is outside the product today. Documented, not built (Phase 3.1 was a no-new-features phase). The demo script must not claim it.
- **No human evaluation yet.** AI explanations, coach questions and rankings have not been rated by independent people; no claim of AI superiority is supported.
- **Demo identity is not authentication** (anyone on this computer can switch identity). Local prototype only.

## Medium
- Resume model can miss a date that is printed in the PDF (real CV: Bachelor's date December 2017 was reported "unreadable"); the person is asked to confirm, nothing is invented.
- Years of experience count internships (real CV: computed 9 vs "7 years" written in the resume). The professional can edit; students do not display it.
- A resume summary can occasionally come out in first person; one case in the synthetic set.
- The student-title filter is keyword-based (English); other languages may pass through and rely on the person's review.
- Rule-based matching does not use "people to meet"; only the AI ranking sees it.
- Objectives text for students may include the intent labels the person ticked ("Grow in my current field; Explore a career transition") because they are kept verbatim.
- Frontend changes have no unit tests (no frontend test runner); they are covered by the Playwright script `tools/e2e_phase31.py` and manual checks.
- Top-1 of the AI ranking varies between identical runs (1 vs 2 of 9 changed), so single runs should not be over-read.

## Low
- Review shows availability and format in lowercase ("evening", "video").
- "Program or field of study" row on Review also includes university and level.
- Live resume analysis of a long CV needs ~3.6k output tokens (limit raised from 2.2k after a real CV was truncated); cost about USD 0.03 per analysis.
- Screenshots are of synthetic data only; the founder's real CV was never captured.
- `api-restart` must be run by the founder after backend changes (the build environment cannot reach her processes).
