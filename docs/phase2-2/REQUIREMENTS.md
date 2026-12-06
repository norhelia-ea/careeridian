# Requirements status (Phase 2.2 prompt)
Legend: Done = implemented and verified by the checks in TEST_RESULTS.md · Partial · Not done.

| § | Requirement | Status | Notes |
|---|---|---|---|
| 3 | Account dropdown (name+avatar, role, My Profile, Sign Out) | Done | Account Settings intentionally omitted |
| 3 | Sign Out → landing, session cleared, data preserved, same profile re-accessible | Done | |
| 3 | Visible Sign In on landing | Done | |
| 3 | No unrestricted list of registered profiles; demo selection separate | Done | UI only; API still returns identities (see LIMITATIONS) |
| 3 | No claim of secure auth, documented | Done | |
| 4 | Official logo, light wordmark on dark / dark on light, no redesign | Done | Recoloured derivative of the same artwork; resolution limited to supplied crop |
| 4 | Nav: Sign In, Create profile, secondary demo | Done | |
| 4 | Headline kept; supporting copy; two-sided value section | Done | |
| 4 | Improved six-portrait visual, synthetic only | Done | |
| 4 | Pillars + prototype disclosure kept | Done | |
| 5 | 6-step onboarding, both roles, step copy as specified | Done | |
| 5 | Resume path marked unavailable, feature flag, no upload/extraction | Done | |
| 5 | Preserve values on back/forward; accurate progress; no duplicates on double submit/refresh | Done | refresh before the last step discards the unsaved draft by design |
| 6 | Deterministic suggested topics, select/deselect/custom/remove, no auto-save, no duplicates, preserved when inputs change, reused in profile editing, not labelled AI | Done | |
| 7 | Layout: narrower left panel, wider form, responsive columns, consistent selects, focus visible | Done | |
| 7 | Professional interests wording | Done | |
| 8 | Phase 3 readiness (interfaces/docs only) | Done | PHASE3_READINESS.md; flag + provider seam only |
| 9 | Instrumentation without free text, synthetic separated, structure for manual vs AI comparison | Done | `method` field carries manual/resume; no conversion rates computed |
| 10 | Tests: backend, typecheck, build, browser, responsive 390/768/1280/1440, regression | Done (see caveats) | Browser checks ran in the cloud workspace, not on the owner's Mac |
| 11 | Screenshots + before/after + value hypotheses | Done | |
| 12 | Docs, screenshots, local commit, stop for approval | Done | |
