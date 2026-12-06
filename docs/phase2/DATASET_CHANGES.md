# Dataset normalisation (Phase 2)

Supplied: circl-phase2-profiles.json (20 professionals, 40 students, 4 requests).

- id `s-nicolás-silva` -> `s-nicolas-silva` (non-ASCII ids break filenames/URLs across macOS normalisation forms)
- 46 generated sentences repaired (e.g. '1 years' -> '1 year'; 'perspectives on to turn...' -> 'perspectives on how to turn...'; 'esg'/'sql'/'ml'/'ai' keep acronym casing)
- `specialties` added to all 60 profiles (0-4 each) by a documented keyword mapping over title, can_help, field_of_study, wants_to_learn (tools/build_seed.py); it is additive and optional
