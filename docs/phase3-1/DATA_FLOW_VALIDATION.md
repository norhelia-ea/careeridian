# Data flow: resume → onboarding → payload → database → profile → matching

Status key: **T** = automated test (`backend/tests/test_phase31.py` unless noted), **B** = checked in browser (see `USER_ACCEPTANCE_TESTING.md`), **—** = not verified.

| Field | Resume suggestion (AI) | Onboarding field | Payload key | DB column | Profile screen | Used in AI matching | Verified |
|---|---|---|---|---|---|---|---|
| Professional experience (student) | `professionalSummary`, `jobs` | Step 3 "Previous professional experience" | `background`, `backgroundField` | `student_profiles.background`, `background_field` | Previous professional experience | yes (`background`) | T, B |
| Current role (professional) | `currentRole`, `currentOrg` (never a student status) | Step 3 | `title`, `company` | `professional_profiles` | yes | yes | T |
| Bio (professional only) | `bio` | Step 3 | `bio` | `bio` | yes | yes | B |
| Education | `education[]` with `end`, `status` | University / level / program | `university`, `level`, `fieldOfStudy` | student columns | yes | partly | T |
| Expected graduation | `status=expected` | not stored as completed | — | — | — | — | T |
| Interests (closed list) | `interests` mapped by `split_interests` | Step 4 chips | `interests` | `interests` (JSON) | yes | yes | T |
| Custom interests | remainder of `interests` | Learning topics | `learnTopics` | `learn_topics` | yes | yes | T |
| Objectives | `objectives`, `careerIntent` | Step 4 objectives text | `objectives` | `objectives` | yes | yes | B |
| Goals (closed list) | mapped only where honest | chips | `goals` | `goals` | yes | yes | B |
| Learning topics | `learnTopics` | Step 4 | `learnTopics` | `learn_topics` | yes | yes | T |
| What I want to learn | built from topics | Step 4 textarea | `wantsToLearn` | `wants_to_learn` | yes | yes | B |
| People to meet | `peopleToMeet` | Step 4 tag input | `peopleToMeet` | `people_to_meet` (new) | yes | yes | T |
| Languages / preferred language | explicit only | Step 5 | `languages`, `preferredLanguage`, `prioritizeSameLanguage` | existing | yes | eligibility + order | B |
| Availability, format, price | never inferred | Step 5/6 | existing | existing | yes | eligibility | B |
| Photo | never from resume | Step 1/Profile | upload endpoint | file + `photo_path` | yes | no | B |
| Nationality, immigration, work authorization | never inferred; dropped from questions | — | — | — | — | — | T |

Rejected suggestions are not applied (`apply()` uses only items the person keeps selected). Nothing is saved until "Create my profile" on Review. Student edits in later steps override resume-filled values because `apply()` runs once, on explicit "Use selected in my profile".
