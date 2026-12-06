// API-backed store. The database is the source of truth; the browser keeps only the chosen demo identity (circl-session-v3),
// the recommendation mode and the demo-mode switch. Every action calls the API, then re-fetches the user's snapshot.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError, type ProInput, type RankMethod, type StudentInput } from "../api";
import { describeNotification } from "../lib/notifications";
import type { AppEvent, Booking, EventType, Person, Professional, RecMode, Role, Snapshot, Student, Survey } from "../types";

const SESSION_KEY = "circl-session-v3";
const MODE_KEY = "circl-mode-v3";
const DEMO_KEY = "careeridian-demo-mode";
const POLL_MS = 8000;
// Profiles this browser has opened (id, first name, role only). Powers the "Profiles on this device" list on Sign In; it is NOT a login token.
const KNOWN_KEY = "careeridian-known-v1";
export interface KnownProfile { id: string; name: string; role: Role }
const readKnown = (): KnownProfile[] => { try { const v = JSON.parse(localStorage.getItem(KNOWN_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && typeof x.name === "string") : []; } catch { return []; } };
const writeKnown = (k: KnownProfile[]) => { try { localStorage.setItem(KNOWN_KEY, JSON.stringify(k.slice(0, 8))); } catch { /* storage blocked */ } };

export interface State extends Snapshot {
  role: Role;
  mode: RecMode;
  surveys: Survey[];
}

export type Action =
  | { t: "viewed"; targetId: string }
  | { t: "pass"; targetId: string }
  | { t: "save"; targetId: string }
  | { t: "connect"; targetId: string; rankMethod?: RankMethod; rankPosition?: number }
  | { t: "respond"; requestId: string; accept: boolean }
  | { t: "simulate"; requestId: string; accept: boolean }
  | { t: "markRead"; ids?: string[]; all?: boolean }
  | { t: "celebrated"; matchId: string }
  | { t: "book"; matchId: string; date: string; time: string; expectedPrice: number }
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
  demoMode: boolean;
  setDemoMode: (on: boolean) => void;
  refresh: () => Promise<void>;
  registerStudent: (b: StudentInput, key?: string) => Promise<Result>;
  registerPro: (b: ProInput, key?: string) => Promise<Result>;
  known: KnownProfile[];
  forgetKnown: (id: string) => void;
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
const readDemo = (): boolean => { try { return localStorage.getItem(DEMO_KEY) === "1"; } catch { return false; } };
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
  const [demoMode, setDemoModeState] = useState<boolean>(readDemo);
  const acked = useRef<Set<string>>(new Set()); // matches already acknowledged this session (a poll must never re-open them)
  const seenNotifs = useRef<Set<string> | null>(null); // null until the first snapshot of an identity has been absorbed
  const polling = useRef(false);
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

  // Keep both participants in sync without switching identities: re-read the snapshot periodically and when the tab regains focus.
  useEffect(() => {
    if (!userId) return;
    const tick = async () => {
      if (document.hidden || polling.current) return;
      polling.current = true;
      try { const s = await api.bootstrap(userId); setSnap(s); setFatal(null); } catch { /* transient: the next tick retries */ } finally { polling.current = false; }
    };
    const t = setInterval(tick, POLL_MS);
    const onVis = () => { if (!document.hidden) void tick(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("focus", onVis); };
  }, [userId]);

  // Announce notifications that arrived since the last snapshot (once each: ids are remembered). Existing unread ones only show on the bell.
  useEffect(() => {
    if (!snap) return;
    if (seenNotifs.current === null) { seenNotifs.current = new Set(snap.notifications.map((n) => n.id)); return; }
    const fresh = snap.notifications.filter((n) => !n.read && !seenNotifs.current!.has(n.id));
    snap.notifications.forEach((n) => seenNotifs.current!.add(n.id));
    if (fresh.length) notify(describeNotification(fresh[0], snap).title + (fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ""), "info");
  }, [snap, notify]);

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
    const m = snap.matches.find((x) => !x.celebrated[side] && !acked.current.has(x.id));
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
        const { r, res } = await run(() => api.connect(u, a.targetId, mode, a.rankMethod ? { rankMethod: a.rankMethod, rankPosition: a.rankPosition ?? 1 } : undefined));
        return res.ok ? { ok: true, mutual: r?.mutual } : res;
      }
      case "respond": return (await run(() => api.respond(u, a.requestId, a.accept, mode))).res;
      case "simulate": return (await run(() => api.simulateResponse(u, a.requestId, a.accept, mode))).res;
      case "markRead": {
        const ids = a.ids ?? [];
        setSnap((x) => (x ? { ...x, notifications: x.notifications.map((n) => (a.all || ids.includes(n.id) ? { ...n, read: true } : n)) } : x));
        return (await run(() => api.markRead(u, a.all ? { all: true } : { ids }), "none")).res;
      }
      case "celebrated": {
        // mark as seen locally first so the modal cannot re-open while the API call is in flight
        const side = snap.me.role === "student" ? "student" : "professional";
        acked.current.add(a.matchId);
        setSnap((x) => (x ? { ...x, matches: x.matches.map((m) => (m.id === a.matchId ? { ...m, celebrated: { ...m.celebrated, [side]: true } } : m)) } : x));
        return (await run(() => api.celebrated(u, a.matchId), "none")).res;
      }
      case "book": return (await run(() => api.book(u, a.matchId, a.date, a.time, a.expectedPrice))).res;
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

  const setDemoMode = useCallback((on: boolean) => { setDemoModeState(on); try { localStorage.setItem(DEMO_KEY, on ? "1" : "0"); } catch { /* ignore */ } }, []);

  const start = useCallback(async (id: string): Promise<Result> => {
    seenNotifs.current = null; acked.current = new Set();
    writeSession(id); lastViewed.current = ""; topicsSeen.current = new Set(); setCelebrate(null); setScheduleFor(null);
    setUserId(id);
    return { ok: true };
  }, []);

  const registerStudent = useCallback(async (b: StudentInput, key?: string): Promise<Result> => {
    try { const s = await api.registerStudent(b, key); await start(s.id); return { ok: true }; }
    catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Registration failed" }; }
  }, [start]);
  const registerPro = useCallback(async (b: ProInput, key?: string): Promise<Result> => {
    try { const p = await api.registerPro(b, key); await start(p.id); return { ok: true }; }
    catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Registration failed" }; }
  }, [start]);
  const signIn = useCallback((id: string) => start(id), [start]);
  const signOut = useCallback(() => { writeSession(null); setUserId(null); setSnap(null); setCelebrate(null); setScheduleFor(null); location.hash = ""; }, []);
  const [known, setKnown] = useState<KnownProfile[]>(readKnown);
  useEffect(() => {
    const me = snap?.identities.find((i) => i.id === userId);
    if (!me || me.synthetic) return;
    setKnown((k) => { if (k.some((x) => x.id === me.id && x.name === me.name)) return k; const n = [{ id: me.id, name: me.name, role: me.role }, ...k.filter((x) => x.id !== me.id)]; writeKnown(n); return n; });
  }, [snap, userId]);
  const forgetKnown = useCallback((id: string) => setKnown((k) => { const n = k.filter((x) => x.id !== id); writeKnown(n); return n; }), []);
  const resetActivity = useCallback(async () => (await run(() => api.resetActivity())).res, [run]);
  const deleteRegistered = useCallback(async (): Promise<Result> => {
    const { res } = await run(() => api.deleteRegistered(), "none");
    if (res.ok) { await refresh(); }
    return res;
  }, [run, refresh]);

  const value = useMemo<Ctx>(() => ({
    state, loading, fatal, me, dispatch, setMode, demoMode, setDemoMode, refresh, registerStudent, registerPro, signIn, signOut, resetActivity, deleteRegistered, known, forgetKnown,
    notice, dismissNotice: () => setNotice(null), celebrate, setCelebrate, scheduleFor, setScheduleFor, page,
    go: (p: string) => { location.hash = "/" + p; },
  }), [state, loading, fatal, me, dispatch, setMode, demoMode, setDemoMode, refresh, registerStudent, registerPro, signIn, signOut, resetActivity, deleteRegistered, known, forgetKnown, notice, celebrate, scheduleFor, page]);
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
