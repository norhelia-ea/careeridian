# Actual test results (Phase 2.2)
Dates: 2026-12-06. "Cloud" = Anthropic cloud workspace (Linux, Python 3.13, Node, headless Chromium via Playwright). "Mac VM" = Linux VM attached to the owner's computer (Python 3.10, Node 22; no browser).

| Check | Where | Result |
|---|---|---|
| Backend pytest (`backend/tests`: 105 from Phases 1-2.1 + 18 new in `test_phase22.py`) | Cloud | **123 passed** |
| Backend pytest, same suite | Mac VM (project folder, temp DBs) | **123 passed** |
| `tsc --noEmit` | Cloud and Mac VM | clean |
| `vite build` | Cloud | OK (Vite's binary does not run in the Mac VM; build not run there) |
| Suggestion logic (`tools/check_suggestions.mjs`, 8 checks) | Cloud | **8/8** (could not run in the Mac VM) |
| Browser checks Phase 2.2 (`tools/e2e_phase22.py`, `browser-checks-phase22.json`) | Cloud, temp DB, ports 8791/5191 | **125/125** |
| Regression: Phase 2.1 browser checks (`tools/e2e_phase21.py`) | Cloud, fresh temp DB | **52/52** |

Not run: the 28 Phase 2.1 layout checks as a separate script (no script was kept); layout coverage in 2.2 comes from the responsive sweep below. Nothing was run in a browser on the owner's own computer.

## What the 125 browser checks cover
Landing (headline, Sign In/Create/demo hierarchy, value propositions, pillars, disclosure, six synthetic portraits only, no personal list, light logo); Spanish landing and step 1; student flow (name+role gating, step 2 copy, resume unavailable, no file input and no resume network traffic, step 3 does not re-ask names, suggestions react to background, nothing auto-selected, select/deselect, custom + case-insensitive duplicate, removal, preservation across back/edit, nothing saved before the end, review, **double-click Create creates exactly one profile**); account menu (contents, no Settings, Escape, My Profile, profile editor reuses suggestions), Sign Out (landing, session cleared, data counts unchanged), Sign In (device list, exact-name lookup, partial name finds nothing, no other profiles shown, no-security notice), demo picker (synthetic only); professional flow (preset role, new wording, risk/compliance suggestions, gating, ET note, price, review, stored values); instrumentation (all 7 event types, no names/topics/free text, duration + method + role, none simulated); responsive 390/768/1280/1440 for landing, onboarding steps 1 and 4, student and professional profile, account menu inside the viewport (no horizontal overflow, no console errors); demo dock does not list registered people.
Backend tests add: lookup exactness and no synthetic leakage, idempotent registration (same key, role mismatch, invalid key), learn-topics validation and compatibility with existing rows, event whitelisting, ES/EN key parity and placeholder parity, every `t("…")` key used in code exists, resume capability off and no upload/extract endpoint.

## Caveats
- Test people ("Testa Onboard", "Paula Probe", "Zed") exist only in temporary databases; automated events are never in the owner's database and must not be counted as adoption.
- Screenshots of identity screens use synthetic identities; the onboarding screenshots show the fictional test names.
