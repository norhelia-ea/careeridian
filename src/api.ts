// Thin client for the Careeridian FastAPI backend. Identity = X-User-Id header (local demo identities, NOT secure authentication).
import type { Booking, ConnectionRequest, Match, Professional, Snapshot, Student, Identity } from "./types";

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

export const api = {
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
  connect: (u: string, toUserId: string, mode: string) => call<{ request: ConnectionRequest; match: Match | null; mutual: boolean }>("POST", "/api/requests", { body: { toUserId, mode }, userId: u }),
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
