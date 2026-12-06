// API-backed store. The database is the source of truth; the browser keeps only the chosen demo identity (circl-session-v3)
// and the recommendation mode. Every action calls the API, then re-fetches the user's snapshot.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError, type ProInput, type StudentInput } from "../api";
import type { AppEvent, Booking, EventType, Person, Professional, RecMode, Role, Snapshot, Student, Survey } from "../types";

const SESSION_KEY = "circl-session-v3";
const MODE_KEY = "circl-mode-v3";

export interface State extends Snapshot {
  role: Role;
  mode: RecMode;
  surveys: Survey[];
}

export type Action =
  | { t: "viewed"; targetId: string }
  | { t: "pass"; targetId: string }
  | { t: "save"; targetId: string }
  | { t: "connect"; targetId: string }
  | { t: "respond"; requestId: string; accept: boolean }
  | { t: "celebrated"; matchId: string }
  | { t: "book"; matchId: string; date: string; time: string }
  | { t: "reschedule"; bookingId: string; date: string; time: string }
  | { t: "cancel"; bookingId: string }
  | { t: "complete"; bookingId: string; notes: string; reflection: string }
  | { t: "bookingPatch"; bookingId: string; patch: Pick<Partial<Booking>, "followUpDraft" | "reminderDate"> }
  | { t: "followUp"; bookingId: string; draft: string }
  | { t: "regen"; matchId: string }
  | { t: "topicsViewed"; matchId: string }
  | { t: "updateMe"; patch: Record<string, unknown> }
  | { t: "survey"; survey: Omit<Survey, "id" | "at"> };

export interface Result { ok: boolean; error?: string; mutual?: boolean }
export interface Notice { id: number; kind: "error" | "info"; text: string }

interface Ctx {
  state: State | null;
  loading: boolean;
  fatal: string | null; // API unreachable
  me: Person | null;
  dispatch: (a: Action) => Promise<Result>;
  setMode: (m: RecMode) => void;
  refresh: () => Promise<void>;
  registerStudent: (b: StudentInput) => Promise<Result>;
  registerPro: (b: ProInput) => Promise<Result>;
  signIn: (id: string) => Promise<Result>;
  signOut: () => void;
  resetActivity: () => Promise<Result>;
  deleteRegistered: () => Promise<Result>;
  notice: Notice | null;
  dismissNotice: () => void;
  celebrate: { matchId: string } | null;
  setCelebrate: (c: Ctx["celebrate"]) => void;
  scheduleFor: string | null;
  setScheduleFor: (m: string | null) => void;
  page: string;
  go: (p: string) => void;
}
const C = createContext<Ctx | null>(null);

const readSession = () => { try { return localStorage.getItem(SESSION_KEY); } catch { return null; } };
const writeSession = (id: string | null) => { try { id ? localStorage.setItem(SESSION_KEY, id) : localStorage.removeItem(SESSION_KEY); } catch { /* storage blocked */ } };
const readMode = (): RecMode => { try { return localStorage.getItem(MODE_KEY) === "baseline" ? "baseline" : "enhanced"; } catch { return "enhanced"; } };

function surveysFrom(events: AppEvent[], uid: string): Survey[] {
  return events.filter((e) => e.type === "survey" && e.userId === uid).map((e) => ({ id: e.id, at: e.at, mode: e.mode, ...(e.payload as Omit<Survey, "id" | "at" | "mode">) }));
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(readSession);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [mode, setModeState] = useState<RecMode>(readMode);
  const [loading, setLoading] = useState<boolean>(!!readSession());
  const [fatal, setFatal] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [celebrate, setCelebrate] = useState<Ctx["celebrate"]>(null);
  const [scheduleFor, setScheduleFor] = useState<string | null>(null);
  const [page, setPage] = useState<string>(() => location.hash.replace("#/", "") || "");
  const seq = useRef(0);
  const draftTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastViewed = useRef("");
  const topicsSeen = useRef<Set<string>>(new Set());

  const notify = useCallback((text: string, kind: Notice["kind"] = "error") => setNotice({ id: ++seq.current, kind, text }), []);

  const load = useCallback(async (id: string) => {
    try {
      const s = await api.bootstrap(id);
      setSnap(s); setFatal(null);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) { writeSession(null); setUserId(null); setSnap(null); }
      else setFatal(e instanceof Error ? e.message : "Cannot reach the API");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (userId) { setLoading(true); void load(userId); } else { setSnap(null); setLoading(false); } }, [userId, load]);
  useEffect(() => {
    const h = () => setPage(location.hash.replace("#/", "") || "");
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 6000); return () => clearTimeout(t); }, [notice]);

  const refresh = useCallback(async () => { if (userId) await load(userId); }, [userId, load]);

  const state = useMemo<State | null>(() => {
    if (!snap || !userId) return null;
    return { ...snap, role: snap.me.role, mode, surveys: surveysFrom(snap.events, userId) };
  }, [snap, mode, userId]);

  const me = useMemo<Person | null>(() => {
    if (!snap) return null;
    return snap.me.role === "student" ? snap.students.find((s) => s.id === snap.me.id) ?? null : snap.pros.find((p) => p.id === snap.me.id) ?? null;
  }, [snap]);

  // Show the match celebration to each side the first time they see the match.
  useEffect(() => {
    if (celebrate || !snap) return;
    const side = snap.me.role === "student" ? "student" : "professional";
    const m = snap.matches.find((x) => !x.celebrated[side]);
    if (m) setCelebrate({ matchId: m.id });
  }, [snap, celebrate]);

  const run = useCallback(async <T,>(fn: () => Promise<T>, after: "refresh" | "none" = "refresh"): Promise<{ r?: T; res: Result }> => {
    try {
      const r = await fn();
      if (after === "refresh") await refresh();
      return { r, res: { ok: true } };
    } catch (e) {
      const error = e instanceof Error ? e.message : "Something went wrong";
      notify(error);
      if (after === "refresh") await refresh(); // re-sync so the UI never shows state the server rejected
      return { res: { ok: false, error } };
    }
  }, [refresh, notify]);

  const dispatch = useCallback(async (a: Action): Promise<Result> => {
    if (!userId || !snap) return { ok: false, error: "No active identity" };
    const u = userId;
    switch (a.t) {
      case "viewed": {
        const key = `${a.targetId}|${mode}`;
        if (lastViewed.current === key) return { ok: true };
        lastViewed.current = key;
        return (await run(() => api.event(u, "profile_viewed", mode, { targetId: a.targetId }), "none")).res;
      }
      case "topicsViewed": {
        if (topicsSeen.current.has(a.matchId)) return { ok: true };
        topicsSeen.current.add(a.matchId);
        return (await run(() => api.event(u, "topics_viewed", mode, { matchId: a.matchId }), "none")).res;
      }
      case "pass": return (await run(() => api.pass(u, a.targetId, mode))).res;
      case "save": return (await run(() => api.toggleSave(u, a.targetId, mode))).res;
      case "connect": {
        const { r, res } = await run(() => api.connect(u, a.targetId, mode));
        return res.ok ? { ok: true, mutual: r?.mutual } : res;
      }
      case "respond": return (await run(() => api.respond(u, a.requestId, a.accept, mode))).res;
      case "celebrated": {
        // mark as seen locally first so the modal cannot re-open while the API call is in flight
        const side = snap.me.role === "student" ? "student" : "professional";
        setSnap((x) => (x ? { ...x, matches: x.matches.map((m) => (m.id === a.matchId ? { ...m, celebrated: { ...m.celebrated, [side]: true } } : m)) } : x));
        return (await run(() => api.celebrated(u, a.matchId), "none")).res;
      }
      case "book": return (await run(() => api.book(u, a.matchId, a.date, a.time, Intl.DateTimeFormat().resolvedOptions().timeZone))).res;
      case "reschedule": return (await run(() => api.reschedule(u, a.bookingId, a.date, a.time))).res;
      case "cancel": return (await run(() => api.cancel(u, a.bookingId))).res;
      case "complete": return (await run(() => api.complete(u, a.bookingId, a.notes, a.reflection))).res;
      case "followUp": return (await run(() => api.patchBooking(u, a.bookingId, { followUpDraft: a.draft, logFollowUp: true }))).res;
      case "regen": return (await run(() => api.regen(u, a.matchId, mode))).res;
      case "bookingPatch": {
        // optimistic local edit, saved to the API after a short pause so typing does not fire a request per keystroke
        setSnap((s) => (s ? { ...s, bookings: s.bookings.map((b) => (b.id === a.bookingId ? { ...b, ...a.patch } : b)) } : s));
        clearTimeout(draftTimers.current[a.bookingId]);
        draftTimers.current[a.bookingId] = setTimeout(() => { api.patchBooking(u, a.bookingId, a.patch).catch((e) => notify(e.message)); }, 500);
        return { ok: true };
      }
      case "updateMe": return (await run(() => api.updateProfile(u, a.patch))).res;
      case "survey": {
        const { mode: m, ...rest } = a.survey;
        return (await run(() => api.event(u, "survey", m, rest as unknown as Record<string, unknown>))).res;
      }
    }
  }, [userId, snap, mode, run, notify]);

  const setMode = useCallback((m: RecMode) => {
    setModeState(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ }
    if (userId) api.event(userId, "mode_changed" satisfies EventType, m, { mode: m }).catch(() => undefined);
  }, [userId]);

  const start = useCallback(async (id: string): Promise<Result> => {
    writeSession(id); lastViewed.current = ""; topicsSeen.current = new Set(); setCelebrate(null); setScheduleFor(null);
    setUserId(id);
    return { ok: true };
  }, []);

  const registerStudent = useCallback(async (b: StudentInput): Promise<Result> => {
    try { const s = await api.registerStudent(b); await start(s.id); return { ok: true }; }
    catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Registration failed" }; }
  }, [start]);
  const registerPro = useCallback(async (b: ProInput): Promise<Result> => {
    try { const p = await api.registerPro(b); await start(p.id); return { ok: true }; }
    catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Registration failed" }; }
  }, [start]);
  const signIn = useCallback((id: string) => start(id), [start]);
  const signOut = useCallback(() => { writeSession(null); setUserId(null); setSnap(null); setCelebrate(null); setScheduleFor(null); location.hash = ""; }, []);
  const resetActivity = useCallback(async () => (await run(() => api.resetActivity())).res, [run]);
  const deleteRegistered = useCallback(async (): Promise<Result> => {
    const { res } = await run(() => api.deleteRegistered(), "none");
    if (res.ok) { await refresh(); }
    return res;
  }, [run, refresh]);

  const value = useMemo<Ctx>(() => ({
    state, loading, fatal, me, dispatch, setMode, refresh, registerStudent, registerPro, signIn, signOut, resetActivity, deleteRegistered,
    notice, dismissNotice: () => setNotice(null), celebrate, setCelebrate, scheduleFor, setScheduleFor, page,
    go: (p: string) => { location.hash = "/" + p; },
  }), [state, loading, fatal, me, dispatch, setMode, refresh, registerStudent, registerPro, signIn, signOut, resetActivity, deleteRegistered, notice, celebrate, scheduleFor, page]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error("useStore outside provider");
  return c;
}

/** For pages that only render with an active identity (App guarantees it). */
export function useSession() {
  const c = useStore();
  if (!c.state || !c.me) throw new Error("useSession without an active identity");
  const state = c.state;
  return { ...c, state, me: c.me, student: state.role === "student" ? (c.me as Student) : null, pro: state.role === "professional" ? (c.me as Professional) : null };
}

export const proById = (s: State, id: string) => s.pros.find((p) => p.id === id)!;
export const studentById = (s: State, id: string) => s.students.find((x) => x.id === id)!;
