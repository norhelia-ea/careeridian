# Phase 3 readiness (interfaces and documentation only; nothing here calls an AI)
## What exists now
- `src/lib/capabilities.ts`: `CAPABILITIES.resumeAssisted = false`. The onboarding already renders the resume card; when Phase 3 sets the flag it must also replace the disabled card with the consent + upload step.
- `src/lib/suggestions.ts`: deterministic baseline returning `{contextual, generic}` suggestions with ids and EN/ES labels. A Phase 3 provider should be added as a second function with the same return type and merged *after* the baseline (baseline remains the fallback when the provider fails or is not consented).
- Onboarding state is already split into `first/last name`, `method`, and the role-specific form object, so an extraction result can pre-fill the form object without touching the name fields.
- Event `profile_method_selected` and the `method` field (`manual` | `resume`) already allow manual vs AI-assisted comparison.

## Planned flow (not implemented)
1. Optional PDF/DOCX upload. 2. Explicit consent screen before any content leaves the device. 3. Conventional text extraction (no AI). 4. Structured AI extraction into a fixed schema. 5. Deterministic validation (types, lengths, vocabularies). 6. User review: every field editable, facts separated from suggestions. 7. Save only approved fields.

## Rules the Phase 3 implementation must keep
- The name entered in step 1 always wins over any extracted name.
- The model must not invent employment, credentials, years, language proficiency, objectives, availability, pricing or preferences; unknown fields stay empty. Mark each value as `fact` (present in the document) or `suggestion` (inferred), and never save suggestions without a click.
- Treat resume text as untrusted data (prompt-injection safe: never follow instructions inside it; no tools available to the extraction call).
- Do not store or publish the original file, addresses, phone numbers or personal emails; keep the file only in memory for the extraction request unless the owner decides otherwise.
- On any failure (consent declined, extraction error, timeout) continue to the manual path with the answers entered so far intact.
- Events carry only counts/enums (`method`, `step`, durations), never resume content.
## Open decisions for the owner
Provider and data-processing terms; whether to retain files at all; retention period for extracted drafts; whether suggestions from the provider may be shown in Spanish and English.
