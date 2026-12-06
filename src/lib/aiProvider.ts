// Where a live AI provider would plug in later.
// The prototype does NOT call any external AI service and ships with no API key.
// To integrate: implement this interface in a small backend service (never in the browser, to keep keys secret),
// then replace the simulated functions in matching.ts and coach.ts with calls to that service.
import type { Explanation, Professional, Student } from "../types";

export interface AIProvider {
  explainConnection(student: Student, pro: Professional): Promise<Explanation>;
  conversationTopics(student: Student, pro: Professional, language: "en" | "es", variant: number): Promise<string[]>;
  followUpDraft(student: Student, pro: Professional, notes: string, language: "en" | "es"): Promise<string>;
}

export const LIVE_AI_CONNECTED = false;
export const SIMULATION_LABEL = "Simulated (no live AI model connected)";
