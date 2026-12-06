// Feature flags / capability states. Kept in ONE place so Phase 3 flips a single switch instead of hunting through the UI.
// resumeAssisted: live resume extraction needs an external AI provider, explicit consent and a privacy workflow (Phase 3).
// While false the onboarding shows the option as "coming soon" and offers NO upload control: nothing is collected or simulated.
export const CAPABILITIES = {
  resumeAssisted: false,
} as const;
