# Methods, prompts and schemas

## Matching methods (kept separate; A and B were not changed)
- **A Baseline rules** (`baselineScore`): industry match 3 + 2 per shared interest + language (3 if preferred language requested and spoken, else 2 if any shared) + 1 if the professional has availability.
- **B Enhanced rules** (`enhancedScore`): 1.5 per shared interest + 1.5 industry + 2.5 per canHelp phrase sharing a token with what the student wants to learn + transition bonus (4 if the student's goal is a transition and the professional came from the student's field, else 1.5) + language (4 when preferred, else 1) + 0.5 availability + 0.5 day overlap. Templated explanations. Limits: keyword overlap only, no synonyms, no semantic similarity.
- **C Live AI** (`backend/ai/matching.py`, prompt `matching-v1`): re-orders the ≤10-person shortlist from B (after filters) and explains. Output per candidate: `ref, score 0–100, evidence[≤3], explanation, mutualValue, limitations`. The score only orders the list; it is shown as "relevance rating", never as a probability.
Both perspectives (student → professional, professional → student) use the same route and schema.

## Prompt versions
`profile-v1`, `matching-v1`, `coach-v1`, `smoke-v1` (in `backend/ai/config.py`; part of every cache key). Prompt texts: `backend/ai/profile.py::SYSTEM`, `matching.py::SYSTEM`, `coach.py::SYSTEM`.

## Schemas (pydantic, enforced)
- **ProfileDraft** = `facts` (stated: currentRole, currentOrg, jobs[title, org, start, end], education[school, program], skills, languages if explicit) · `inferred` (industry, functionalArea, seniority) · `suggestions` (specialties = demonstrated expertise, interests, industries, functionalAreas, bio ≤280 chars, helpWith, learn = possible future interests, networkingObjectives, peopleToMeet) · `missing[]` · `ambiguous[]` · `excerpts[]` (never shown publicly).
- **RankOut** = `rankings[]` of the item above. **CoachOut** = `objective`, `opening`, exactly 3 `questions[text, why]`, distinct (also rejected when the first five words coincide).
- **Years of experience** are computed in code (`years_of_experience`): union of employment intervals (overlaps counted once), year-only dates count as whole years (so a "2016" start and end counts 12 months), undated roles are skipped and reported. The model's own number is never used.

## Apply rules (profile builder)
Nothing is selected automatically. Intent chips pre-fill the student's goals (a direct mapping of what the person chose); AI suggestions are saved only if the person selects them. Availability, preferred language, meeting format and price are never filled from a resume and must be confirmed in step 5. The name entered in step 1 always wins. The existing registration endpoint creates the profile only at the final "Create my profile".
