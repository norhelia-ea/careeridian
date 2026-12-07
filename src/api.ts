// Thin client for the Careeridian FastAPI backend. Identity = X-User-Id header (local demo identities, NOT secure authentication).
import type { Booking, ConnectionRequest, Match, Professional, Snapshot, Student, Identity } from "./types";

export type RankMethod = "baseline" | "enhanced" | "live_ai" | "cached_ai" | "rule_based_fallback";

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function detail(j: unknown, fallback: string): string {
  const d = (j as { detail?: unknown } | null)?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e: { loc?: unknown[]; msg?: string }) => `${(e.loc ?? []).slice(1).join(".")}: ${e.msg ?? "invalid"}`).join("; ");
  return fallback;
}

async function call<T>(method: string, path: string, opts: { body?: unknown; userId?: string; key?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(opts.userId ? { "X-User-Id": opts.userId } : {}), ...(opts.key ? { "X-Idempotency-Key": opts.key } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the Careeridian API. Start it with: npm run api", 0);
  }
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(detail(j, `Request failed (${res.status})`), res.status);
  return j as T;
}

export type StudentInput = Omit<Student, "id" | "role" | "avatar" | "synthetic">;
export type ProInput = Omit<Professional, "id" | "role" | "avatar" | "synthetic">;

export type AIStatus = { configured: boolean; model: string; features: Record<"profile" | "matching" | "coach", { available: boolean; reason: string; spentUsd: number; budgetUsd: number }>; totalSpentUsd: number; totalBudgetUsd: number; remainingUsd: number };
export type ProfileDraft = {
  facts: { currentRole: string; currentOrg: string; jobs: { title: string; org: string; start: string | null; end: string | null }[]; education: { school: string; program: string; end?: string | null; status?: string }[]; skills: string[]; languages: string[] };
  inferred: { industry: string; functionalArea: string; seniority: string };
  suggestions: { specialties: string[]; interests: string[]; industries: string[]; functionalAreas: string[]; bio: string; professionalSummary: string; helpWith: string[]; learn: string[]; networkingObjectives: string[]; peopleToMeet: string[] };
  missing: string[]; ambiguous: string[]; excerpts: string[];
};
export type SuggestResult =
  | { available: false; kind: string; message: string; label: "rule_based_fallback" }
  | { available: true; label: "live_ai" | "cached_ai"; source: "live" | "cache"; usage: { inputTokens: number; outputTokens: number; costUsd: number; latencyMs: number; model: string }; draft: ProfileDraft;
      computed: { years: number; months: number; jobsCounted: number; jobsSkipped: number; industryCategory: string; backgroundField: string; approximate?: boolean; reconciled?: string[]; customInterests?: string[] }; truncated: boolean };

async function aiForm(path: string, form: FormData): Promise<{ resumeId: string; fileType: string; characters: number; truncated: boolean; redactions: Record<string, number> }> {
  let res: Response;
  try { res = await fetch(path, { method: "POST", body: form }); } catch { throw new ApiError("Cannot reach the Careeridian API. Start it with: npm run api", 0); }
  const j = await res.json().catch(() => null);
  if (!res.ok) { const d = (j as { detail?: { message?: string; code?: string } } | null)?.detail; throw new ApiError(typeof d === "object" && d?.message ? d.message : `Request failed (${res.status})`, res.status); }
  return j;
}

export type RankItem = { id: string; rank: number; score: number; evidence: string[]; explanation: string; mutualValue: string; limitations: string };
export type RankResult =
  | { available: false; kind: string; message: string; label: "rule_based_fallback" }
  | { available: true; label: "live_ai" | "cached_ai"; source: "live" | "cache"; usage: { inputTokens: number; outputTokens: number; costUsd: number; latencyMs: number; model: string }; order: RankItem[]; shortlist: number; scoreNote: string };
export type CoachResult =
  | { available: false; kind: string; message: string; label: "rule_based_fallback" }
  | { available: true; label: "live_ai" | "cached_ai"; source: "live" | "cache"; usage: { inputTokens: number; outputTokens: number; costUsd: number; latencyMs: number; model: string };
      objective: string; opening: string; questions: { text: string; why: string }[] };

export const api = {
  matchingRank: (userId: string, b: { candidateIds: string[]; lang: string; filters: string; refresh?: boolean }) => call<RankResult>("POST", "/api/ai/matching/rank", { body: b, userId }),
  coachGenerate: (userId: string, b: { matchId: string; lang: string; refresh?: boolean }) => call<CoachResult>("POST", "/api/ai/coach/generate", { body: b, userId }),
  aiStatus: () => call<AIStatus>("GET", "/api/ai/status"),
  resumeUpload: (file: File) => { const f = new FormData(); f.append("file", file); f.append("consent", "yes"); return aiForm("/api/ai/resume/upload", f); },
  resumeDiscard: (id: string) => call<{ ok: true }>("DELETE", `/api/ai/resume/${encodeURIComponent(id)}`).catch(() => ({ ok: true as const })),
  profileSuggest: (b: { resumeId: string; role: "student" | "professional"; firstName: string; intents: string[]; target: string; lang: string; refresh?: boolean }) =>
    call<SuggestResult>("POST", "/api/ai/profile/suggest", { body: { ...b, consent: true } }),
  health: () => call<{ ok: boolean; liveAI: boolean; auth: string }>("GET", "/api/health"),
  identities: () => call<Identity[]>("GET", "/api/identities"),
  registerStudent: (b: StudentInput, key?: string) => call<Student>("POST", "/api/register/student", { body: b, key }),
  registerPro: (b: ProInput, key?: string) => call<Professional>("POST", "/api/register/professional", { body: b, key }),
  signinLookup: (firstName: string, lastName: string) => call<{ matches: { id: string; role: "student" | "professional"; name: string }[] }>("POST", "/api/signin/lookup", { body: { firstName, lastName } }),
  onboardingEvent: (type: string, payload: Record<string, unknown>, userId?: string) => call<{ ok: true }>("POST", "/api/onboarding/events", { body: { type, payload }, userId }).catch(() => ({ ok: true as const })),
  bootstrap: (userId: string) => call<Snapshot>("GET", `/api/bootstrap?user_id=${encodeURIComponent(userId)}`),
  uploadPhoto: async (u: string, file: File): Promise<{ ok: true; photo: number }> => {
    let res: Response;
    try { res = await fetch("/api/profile/photo", { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "X-User-Id": u }, body: file }); }
    catch { throw new ApiError("Cannot reach the Careeridian API. Start it with: npm run api", 0); }
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(detail(j, `Upload failed (${res.status})`), res.status);
    return j;
  },
  deletePhoto: (u: string) => call<{ ok: true; photo: number }>("DELETE", "/api/profile/photo", { userId: u }),
  updateProfile: (u: string, patch: Record<string, unknown>) => call<{ ok: true }>("PUT", "/api/profile", { body: patch, userId: u }),
  connect: (u: string, toUserId: string, mode: string, attr?: { rankMethod: RankMethod; rankPosition: number }) => call<{ request: ConnectionRequest; match: Match | null; mutual: boolean }>("POST", "/api/requests", { body: { toUserId, mode, ...(attr ?? {}) }, userId: u }),
  respond: (u: string, id: string, accept: boolean, mode: string) => call<{ ok: true; match: Match | null }>("POST", `/api/requests/${id}/respond`, { body: { accept, mode }, userId: u }),
  celebrated: (u: string, matchId: string) => call<{ ok: true }>("POST", `/api/matches/${matchId}/celebrated`, { userId: u }),
  regen: (u: string, matchId: string, mode: string) => call<{ ok: true }>("POST", `/api/matches/${matchId}/regen?mode=${mode}`, { userId: u }),
  toggleSave: (u: string, target: string, mode: string) => call<{ saved: boolean }>("POST", `/api/saves/${target}?mode=${mode}`, { userId: u }),
  pass: (u: string, target: string, mode: string) => call<{ ok: true }>("POST", `/api/passes/${target}?mode=${mode}`, { userId: u }),
  event: (u: string, type: string, mode: string, payload: Record<string, unknown> = {}) => call<{ ok: true }>("POST", "/api/events", { body: { type, mode, payload }, userId: u }),
  book: (u: string, matchId: string, date: string, time: string, expectedPrice: number) => call<Booking>("POST", "/api/bookings", { body: { matchId, date, time, expectedPrice }, userId: u }),
  reschedule: (u: string, id: string, date: string, time: string) => call<{ ok: true }>("POST", `/api/bookings/${id}/reschedule`, { body: { date, time }, userId: u }),
  cancel: (u: string, id: string) => call<{ ok: true }>("POST", `/api/bookings/${id}/cancel`, { userId: u }),
  complete: (u: string, id: string, notes: string, reflection: string) => call<{ ok: true }>("POST", `/api/bookings/${id}/complete`, { body: { notes, reflection }, userId: u }),
  patchBooking: (u: string, id: string, patch: { followUpDraft?: string; reminderDate?: string; logFollowUp?: boolean }) => call<{ ok: true }>("PATCH", `/api/bookings/${id}`, { body: patch, userId: u }),
  markRead: (u: string, body: { ids?: string[]; all?: boolean }) => call<{ ok: true }>("POST", "/api/notifications/read", { body, userId: u }),
  simulateResponse: (u: string, requestId: string, accept: boolean, mode: string) => call<{ ok: true; simulated: true; match: Match | null }>("POST", "/api/demo/simulate-response", { body: { requestId, accept, confirm: true, mode }, userId: u }),
  resetActivity: () => call<{ ok: true }>("POST", "/api/demo/reset-activity", { body: { confirm: true } }),
  deleteRegistered: () => call<{ ok: true; deleted: number }>("POST", "/api/demo/delete-registered", { body: { confirm: true } }),
};
