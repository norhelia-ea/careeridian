// Provider interface for recommendation + explanation logic.
//
// What exists today:
//   - "baseline"  : local deterministic weights (comparison condition).
//   - "enhanced"  : "Enhanced Rules (simulated)": local weighted rules + templated, grounded explanations. NOT a language model.
// What does NOT exist: any live AI call. No API key is read, shipped or required, and nothing here makes a network request.
//
// To add a real model later: implement MatchingProvider in a small backend service (never in the browser, so keys stay secret),
// set `available: true` there, and register it in PROVIDERS. The UI only talks to this interface.
import type { Explanation, Professional, RecMode, ScoredPro, ScoredStudent, Student } from "../types";
import { explainForPro, explainForStudent, rank, rankStudents } from "./matching";

export interface MatchingProvider {
  id: string;
  label: string;
  kind: "local-rules" | "live-ai";
  available: boolean; // false = placeholder only; must never be selectable
  simulated: boolean;
  rankForStudent(student: Student, pros: Professional[], excludeIds: string[]): ScoredPro[];
  rankForProfessional(pro: Professional, students: Student[], excludeIds: string[]): ScoredStudent[];
  explainForStudent(student: Student, pro: Professional): Explanation;
  explainForProfessional(student: Student, pro: Professional): Explanation;
}

const local = (mode: RecMode): MatchingProvider => ({
  id: mode,
  label: mode === "baseline" ? "Baseline (simple filters)" : "Enhanced Rules (simulated)",
  kind: "local-rules",
  available: true,
  simulated: mode === "enhanced",
  rankForStudent: (s, p, ex) => rank(s, p, mode, ex),
  rankForProfessional: (p, s, ex) => rankStudents(p, s, mode, ex),
  explainForStudent,
  explainForProfessional: explainForPro,
});

/** Placeholder for a future model-backed provider. Not implemented, not selectable, makes no calls. */
export const LIVE_AI_PLACEHOLDER: MatchingProvider = {
  id: "live-ai",
  label: "Live AI (not connected)",
  kind: "live-ai",
  available: false,
  simulated: false,
  rankForStudent: () => { throw new Error("Live AI provider is not implemented in this prototype."); },
  rankForProfessional: () => { throw new Error("Live AI provider is not implemented in this prototype."); },
  explainForStudent: () => { throw new Error("Live AI provider is not implemented in this prototype."); },
  explainForProfessional: () => { throw new Error("Live AI provider is not implemented in this prototype."); },
};

export const PROVIDERS: Record<RecMode, MatchingProvider> = { baseline: local("baseline"), enhanced: local("enhanced") };
export const providerFor = (mode: RecMode): MatchingProvider => PROVIDERS[mode];

export const LIVE_AI_CONNECTED = false;
export const MODE_LABEL: Record<RecMode, string> = { baseline: "Baseline", enhanced: "Enhanced Rules (simulated)" };
export const SIMULATION_LABEL = "Simulated: local rules, no AI model connected";
