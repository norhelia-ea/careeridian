import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { ME_ID, PROFESSIONALS, STUDENTS, seedRequests } from "../data/seed";
import type {
  AppEvent, Booking, ConnectionRequest, EventType, Match, Professional, RecMode, Role, Student, Survey,
} from "../types";
import { userTz } from "../lib/slots";

const KEY = "circl-demo-v2";
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;

export interface State {
  started: boolean;
  onboarded: boolean;
  role: Role;
  mode: RecMode;
  students: Student[];
  pros: Professional[];
  actingProId: string;
  requests: ConnectionRequest[];
  matches: Match[];
  bookings: Booking[];
  passedByStudent: string[];
  saved: string[];
  events: AppEvent[];
  surveys: Survey[];
}

const fresh = (): State => ({
  started: false, onboarded: false, role: "student", mode: "ai",
  students: STUDENTS.map((s) => ({ ...s })),
  pros: PROFESSIONALS.map((p) => ({ ...p })),
  actingProId: "p-sarah",
  requests: seedRequests(Date.now()),
  matches: [], bookings: [], passedByStudent: [], saved: [], events: [], surveys: [],
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...(JSON.parse(raw) as State) };
  } catch { /* ignore corrupted storage */ }
  return fresh();
}

type Action =
  | { t: "start" }
  | { t: "onboard"; patch: Partial<Student> }
  | { t: "role"; role: Role }
  | { t: "mode"; mode: RecMode }
  | { t: "actAs"; proId: string }
  | { t: "viewed"; proId: string }
  | { t: "pass"; proId: string }
  | { t: "save"; proId: string }
  | { t: "connect"; proId: string }
  | { t: "respond"; requestId: string; accept: boolean }
  | { t: "celebrated"; matchId: string; side: "student" | "professional" }
  | { t: "book"; matchId: string; date: string; time: string }
  | { t: "reschedule"; bookingId: string; date: string; time: string }
  | { t: "cancel"; bookingId: string }
  | { t: "complete"; bookingId: string; notes: string; reflection: string }
  | { t: "bookingPatch"; bookingId: string; patch: Partial<Booking> }
  | { t: "followUp"; bookingId: string; draft: string }
  | { t: "regen"; matchId: string }
  | { t: "topicsViewed"; matchId: string }
  | { t: "updatePro"; proId: string; patch: Partial<Professional> }
  | { t: "updateMe"; patch: Partial<Student> }
  | { t: "survey"; survey: Omit<Survey, "id" | "at"> }
  | { t: "reset" };

function ev(s: State, type: EventType, payload?: AppEvent["payload"]): AppEvent[] {
  return [...s.events, { id: uid("e"), type, at: Date.now(), mode: s.mode, role: s.role, payload }];
}

function reduce(s: State, a: Action): State {
  switch (a.t) {
    case "start": return { ...s, started: true };
    case "onboard": return { ...s, onboarded: true, students: s.students.map((x) => (x.id === ME_ID ? { ...x, ...a.patch } : x)) };
    case "updateMe": return { ...s, students: s.students.map((x) => (x.id === ME_ID ? { ...x, ...a.patch } : x)) };
    case "role": {
      // when switching to the professional side, act as the professional with the newest pending request
      if (a.role === "professional") {
        const latest = [...s.requests].filter((r) => r.status === "pending" && !r.demoSeed).sort((x, y) => y.createdAt - x.createdAt)[0];
        return { ...s, role: a.role, actingProId: latest ? latest.proId : s.actingProId };
      }
      return { ...s, role: a.role };
    }
    case "mode": return { ...s, mode: a.mode, events: ev({ ...s, mode: a.mode }, "mode_changed", { mode: a.mode }) };
    case "actAs": return { ...s, actingProId: a.proId };
    case "viewed": {
      const last = s.events[s.events.length - 1];
      if (last && last.type === "profile_viewed" && last.payload?.proId === a.proId && last.mode === s.mode) return s;
      return { ...s, events: ev(s, "profile_viewed", { proId: a.proId }) };
    }
    case "pass": return { ...s, passedByStudent: [...s.passedByStudent, a.proId], events: ev(s, "profile_passed", { proId: a.proId }) };
    case "save": {
      const has = s.saved.includes(a.proId);
      return { ...s, saved: has ? s.saved.filter((x) => x !== a.proId) : [...s.saved, a.proId], events: has ? s.events : ev(s, "profile_saved", { proId: a.proId }) };
    }
    case "connect": {
      if (s.requests.some((r) => r.studentId === ME_ID && r.proId === a.proId)) return s;
      const r: ConnectionRequest = { id: uid("r"), studentId: ME_ID, proId: a.proId, status: "pending", createdAt: Date.now(), mode: s.mode };
      return { ...s, requests: [...s.requests, r], events: ev(s, "connection_requested", { proId: a.proId }) };
    }
    case "respond": {
      const r = s.requests.find((x) => x.id === a.requestId);
      if (!r || r.status !== "pending") return s;
      const requests = s.requests.map((x) => (x.id === r.id ? { ...x, status: a.accept ? ("accepted" as const) : ("passed" as const) } : x));
      if (!a.accept) return { ...s, requests, events: ev(s, "connection_passed", { requestId: r.id }) };
      let events = ev(s, "connection_accepted", { requestId: r.id });
      const exists = s.matches.some((m) => m.studentId === r.studentId && m.proId === r.proId);
      const matches = exists ? s.matches : [...s.matches, { id: uid("m"), studentId: r.studentId, proId: r.proId, createdAt: Date.now(), coachVariant: 0, celebrated: { student: false, professional: false } }];
      if (!exists) events = [...events, { id: uid("e"), type: "match_created", at: Date.now(), mode: s.mode, role: s.role, payload: { studentId: r.studentId, proId: r.proId } }];
      return { ...s, requests, matches, events };
    }
    case "celebrated": return { ...s, matches: s.matches.map((m) => (m.id === a.matchId ? { ...m, celebrated: { ...m.celebrated, [a.side]: true } } : m)) };
    case "book": {
      const m = s.matches.find((x) => x.id === a.matchId);
      if (!m) return s;
      if (s.bookings.some((b) => b.matchId === a.matchId && b.status === "scheduled")) return s; // no duplicate booking
      if (s.bookings.some((b) => b.proId === m.proId && b.status === "scheduled" && b.date === a.date && b.time === a.time)) return s; // slot taken
      const b: Booking = { id: uid("b"), matchId: m.id, proId: m.proId, date: a.date, time: a.time, tz: userTz(), status: "scheduled", notes: "", reflection: "", followUpDraft: "", reminderDate: "", createdAt: Date.now() };
      return { ...s, bookings: [...s.bookings, b], events: ev(s, "coffee_chat_scheduled", { matchId: m.id }) };
    }
    case "reschedule": {
      const b = s.bookings.find((x) => x.id === a.bookingId);
      if (!b) return s;
      if (s.bookings.some((x) => x.id !== b.id && x.proId === b.proId && x.status === "scheduled" && x.date === a.date && x.time === a.time)) return s;
      return { ...s, bookings: s.bookings.map((x) => (x.id === b.id ? { ...x, date: a.date, time: a.time } : x)), events: ev(s, "coffee_chat_rescheduled", { bookingId: b.id }) };
    }
    case "cancel": return { ...s, bookings: s.bookings.map((x) => (x.id === a.bookingId ? { ...x, status: "cancelled" as const } : x)), events: ev(s, "coffee_chat_cancelled", { bookingId: a.bookingId }) };
    case "complete": return { ...s, bookings: s.bookings.map((x) => (x.id === a.bookingId ? { ...x, status: "completed" as const, notes: a.notes, reflection: a.reflection } : x)), events: ev(s, "coffee_chat_completed", { bookingId: a.bookingId }) };
    case "bookingPatch": return { ...s, bookings: s.bookings.map((x) => (x.id === a.bookingId ? { ...x, ...a.patch } : x)) };
    case "followUp": return { ...s, bookings: s.bookings.map((x) => (x.id === a.bookingId ? { ...x, followUpDraft: a.draft } : x)), events: ev(s, "follow_up_created", { bookingId: a.bookingId }) };
    case "regen": return { ...s, matches: s.matches.map((m) => (m.id === a.matchId ? { ...m, coachVariant: m.coachVariant + 1 } : m)), events: ev(s, "topics_regenerated", { matchId: a.matchId }) };
    case "topicsViewed": {
      const seen = s.events.some((e) => e.type === "topics_viewed" && e.payload?.matchId === a.matchId);
      return seen ? s : { ...s, events: ev(s, "topics_viewed", { matchId: a.matchId }) };
    }
    case "updatePro": return { ...s, pros: s.pros.map((p) => (p.id === a.proId ? { ...p, ...a.patch } : p)) };
    case "survey": return { ...s, surveys: [...s.surveys, { ...a.survey, id: uid("sv"), at: Date.now() }] };
    case "reset": return fresh();
  }
}

interface Ctx {
  state: State;
  dispatch: (a: Action) => void;
  me: Student;
  celebrate: { matchId: string; side: "student" | "professional" } | null;
  setCelebrate: (c: Ctx["celebrate"]) => void;
  scheduleFor: string | null; // matchId whose scheduler is open
  setScheduleFor: (m: string | null) => void;
  page: string;
  go: (p: string) => void;
}
const C = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatchRaw] = useReducer(reduce, undefined, load);
  const [celebrate, setCelebrate] = useState<Ctx["celebrate"]>(null);
  const [scheduleFor, setScheduleFor] = useState<string | null>(null);
  const [page, setPage] = useState<string>(() => location.hash.replace("#/", "") || "");

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } }, [state]);
  useEffect(() => {
    const h = () => setPage(location.hash.replace("#/", "") || "");
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);

  // Show the match celebration to each side the first time they see the match.
  useEffect(() => {
    if (celebrate) return;
    const side = state.role === "student" ? "student" : "professional";
    const m = state.matches.find((x) => !x.celebrated[side] && (side === "student" ? x.studentId === ME_ID : x.proId === state.actingProId));
    if (m) setCelebrate({ matchId: m.id, side });
  }, [state.matches, state.role, state.actingProId, celebrate]);

  const value = useMemo<Ctx>(() => ({
    state,
    dispatch: dispatchRaw,
    me: state.students.find((s) => s.id === ME_ID)!,
    celebrate, setCelebrate, scheduleFor, setScheduleFor,
    page,
    go: (p: string) => { location.hash = "/" + p; },
  }), [state, celebrate, scheduleFor, page]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error("useStore outside provider");
  return c;
}

export const proById = (s: State, id: string) => s.pros.find((p) => p.id === id)!;
export const studentById = (s: State, id: string) => s.students.find((x) => x.id === id)!;
export { ME_ID };
