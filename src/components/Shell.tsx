import { Bell, BarChart3, ChevronDown, LogOut, Bookmark, Calendar, Check, Coffee, Compass, Inbox, Info, RotateCcw, SlidersHorizontal, Trash2, User, UserPlus, Users, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MODE_LABEL } from "../lib/aiProvider";
import { useI18n, tx } from "../lib/i18n";
import { describeNotification } from "../lib/notifications";
import { useSession, useStore } from "../state/store";
import type { Role } from "../types";
import { Avatar } from "./Avatar";

/** Official Careeridian logo, cropped unchanged from the supplied artwork (public/brand). The icon and the wordmark keep their original
 *  proportions. On dark surfaces (`light`) the SAME wordmark artwork is used with its glyph colour switched to white (same alpha, same shape,
 *  no redesign) and no background tile; the purple icon is transparent and works on both. Source resolution is the supplied crop (339x48 wordmark). */
const LOGO_H = { sm: 30, md: 36, lg: 44 } as const;
export const Logo = ({ light = false, size = "md" }: { light?: boolean; size?: keyof typeof LOGO_H }) => {
  const h = LOGO_H[size];
  const mark = (
    <span className="inline-flex items-center gap-2.5">
      <img src="/brand/careeridian-icon.png" alt="" width={h} height={h} style={{ height: h, width: h }} draggable={false} />
      <img src={light ? "/brand/careeridian-wordmark-light.png" : "/brand/careeridian-wordmark.png"} alt="Careeridian" style={{ height: Math.round(h * 0.62), width: "auto" }} draggable={false} />
    </span>
  );
  return mark;
};

interface NavItem { key: string; label: string; short: string; icon: ReactNode }
const ic = (C: typeof Compass) => <C size={20} aria-hidden />;

export const NAV: Record<Role, NavItem[]> = {
  student: [
    { key: "discover", label: "Discover", short: "Discover", icon: ic(Compass) },
    { key: "matches", label: "My Connections", short: "Connections", icon: ic(Users) },
    { key: "chats", label: "Coffee Chats", short: "Chats", icon: ic(Coffee) },
    { key: "saved", label: "Saved", short: "Saved", icon: ic(Bookmark) },
    { key: "profile", label: "Profile", short: "Profile", icon: ic(User) },
  ],
  professional: [
    { key: "discover", label: "Discover", short: "Discover", icon: ic(Compass) },
    { key: "requests", label: "Requests", short: "Requests", icon: ic(Inbox) },
    { key: "matches", label: "My Connections", short: "Connections", icon: ic(Users) },
    { key: "chats", label: "Coffee Chats", short: "Chats", icon: ic(Coffee) },
    { key: "availability", label: "Availability", short: "Hours", icon: ic(Calendar) },
    { key: "profile", label: "Profile", short: "Profile", icon: ic(User) },
  ],
};
export const defaultPage = (r: Role) => NAV[r][0].key;

/** Counts shown on navigation items. Derived from persisted state only (requests, notifications), never from the browser. */
export function useBadges(): Record<string, number> {
  const { state } = useSession();
  const unread = state.notifications.filter((n) => !n.read);
  const incoming = state.requests.filter((r) => r.initiatedBy !== state.role && r.status === "pending").length;
  const accepted = unread.filter((n) => n.kind === "request_accepted").length;
  const booking = unread.filter((n) => n.kind.startsWith("booking_")).length;
  return state.role === "professional" ? { requests: incoming, matches: accepted, chats: booking } : { matches: incoming + accepted, chats: booking };
}

const Badge = ({ n }: { n: number }) => (n > 0 ? <span className="ml-1.5 inline-grid min-w-[18px] place-items-center rounded-full bg-lavender px-1.5 text-[10px] font-extrabold leading-[18px] text-white" aria-label={`${n} new`}>{n > 9 ? "9+" : n}</span> : null);

function NotificationBell() {
  const { state, dispatch, go } = useSession();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = state.notifications.filter((n) => !n.read).length;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const items = state.notifications.slice(0, 12);
  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative grid h-10 w-10 place-items-center rounded-full text-midnight hover:bg-cloud">
        <Bell size={20} aria-hidden />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-lavender px-1 text-[10px] font-extrabold leading-[18px] text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label={tx("Notifications")} className="pop absolute right-0 top-12 z-40 w-[340px] max-w-[calc(100vw-24px)] rounded-card border border-line bg-white p-3 shadow-soft">
          <div className="flex items-center justify-between px-2 pb-2">
            <p className="text-sm font-extrabold">{tx("Notifications")}</p>
            {unread > 0 && <button className="text-xs font-bold text-lavender hover:underline" onClick={() => dispatch({ t: "markRead", all: true })}><Check size={12} className="mr-1 inline" aria-hidden />{tx("Mark all as read")}</button>}
          </div>
          {items.length === 0 ? <p className="px-2 py-6 text-center text-sm text-muted">{tx("You’re all caught up.")}</p> : (
            <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
              {items.map((n) => {
                const v = describeNotification(n, state);
                return (
                  <li key={n.id}>
                    <button onClick={() => { void dispatch({ t: "markRead", ids: [n.id] }); setOpen(false); go(v.page); }} className={`flex w-full gap-3 rounded-tile px-3 py-2.5 text-left hover:bg-cloud ${n.read ? "" : "bg-lavender-soft/40"}`}>
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-lavender"}`} aria-hidden />
                      <span className="min-w-0"><span className="block text-sm font-bold leading-snug">{v.title}</span>{v.detail && <span className="mt-0.5 block text-xs text-muted">{v.detail}</span>}{v.demo && <SimBadge text={tx("Demo response")} />}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function TopNav({ page }: { page: string }) {
  const { state, go } = useSession();
  const role = state.role;
  const badges = useBadges();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-[68px] max-w-[1400px] items-center justify-between gap-4 px-5 lg:px-10">
        <button onClick={() => go(defaultPage(role))} aria-label={tx("Careeridian home")} className="shrink-0"><Logo size="sm" /></button>
        <nav className="hidden items-center gap-1 lg:flex" aria-label={tx("Main navigation")}>
          {NAV[role].map((n) => (
            <button key={n.key} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}
              className={`inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold transition ${page === n.key ? "bg-lavender-soft text-lavender-dark" : "text-muted hover:text-midnight"}`}>{tx(n.label)}<Badge n={badges[n.key] ?? 0} /></button>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <NotificationBell />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

/** Account dropdown (top right). Sign Out only ends the local session on this browser; nothing in the database changes. */
export function AccountMenu() {
  const { state, me, go, signOut } = useSession();
  const { t, lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const full = [me.firstName, me.lastName].filter(Boolean).join(" ");
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={`${t("acct.menu")}: ${me.firstName}`} data-testid="account-button"
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 hover:bg-cloud focus-visible:outline focus-visible:outline-2 focus-visible:outline-lavender">
        <Avatar id={me.id} style={me.avatar} name={me.firstName} className="h-9 w-9 rounded-full" />
        <span className="hidden text-sm font-bold sm:block">{me.firstName}</span>
        <ChevronDown size={14} className="text-muted" aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label={t("acct.menu")} data-testid="account-menu" className="pop absolute right-0 top-[calc(100%+8px)] z-50 w-72 max-w-[calc(100vw-24px)] rounded-card border border-line bg-white p-3 shadow-soft">
          <div className="flex items-center gap-3 border-b border-line px-1 pb-3">
            <Avatar id={me.id} style={me.avatar} name={me.firstName} className="h-12 w-12 shrink-0 rounded-full" />
            <div className="min-w-0"><p className="truncate font-extrabold">{full}</p><p className="text-xs font-semibold capitalize text-muted">{state.role === "student" ? t("common.student") : t("common.professional")}</p></div>
          </div>
          <div className="py-2">
            <button role="menuitem" onClick={() => { setOpen(false); go("profile"); }} className="flex w-full items-center gap-2.5 rounded-tile px-3 py-2.5 text-left text-sm font-semibold hover:bg-cloud"><User size={16} aria-hidden />{t("acct.profile")}</button>
            <button role="menuitem" onClick={() => { setOpen(false); signOut(); }} className="flex w-full items-center gap-2.5 rounded-tile px-3 py-2.5 text-left text-sm font-semibold hover:bg-cloud"><LogOut size={16} aria-hidden />{t("acct.signOut")}</button>
          </div>
          <div className="flex items-center justify-between border-t border-line px-1 pt-3">
            <span className="text-xs font-semibold text-muted">{t("common.language")}</span>
            <LangSwitch lang={lang} setLang={setLang} />
          </div>
          <p className="mt-2 px-1 text-[11px] leading-snug text-muted">{t("acct.note")}</p>
        </div>
      )}
    </div>
  );
}

export function LangSwitch({ lang, setLang, dark = false }: { lang: "en" | "es"; setLang: (l: "en" | "es") => void; dark?: boolean }) {
  const b = (l: "en" | "es") => `rounded-full px-2.5 py-1 text-xs font-bold ${lang === l ? (dark ? "bg-white text-midnight" : "bg-lavender text-white") : dark ? "text-white/80 hover:text-white" : "text-muted hover:text-midnight"}`;
  return <div className={`inline-flex gap-0.5 rounded-full p-0.5 ${dark ? "bg-white/10" : "bg-cloud"}`} role="group" aria-label={tx("Language")}><button className={b("en")} aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button><button className={b("es")} aria-pressed={lang === "es"} onClick={() => setLang("es")}>ES</button></div>;
}

export function BottomNav({ page }: { page: string }) {
  const { state, go } = useSession();
  const badges = useBadges();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white px-1 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label={tx("Main navigation")}>
      {NAV[state.role].map((n) => (
        <button key={n.key} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}
          className={`relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold ${page === n.key ? "text-lavender" : "text-muted"}`}>
          {n.icon}<span className="max-w-full truncate">{tx(n.short)}</span>
          {(badges[n.key] ?? 0) > 0 && <span className="absolute right-[22%] top-1.5 grid min-w-[16px] place-items-center rounded-full bg-lavender px-1 text-[9px] font-extrabold leading-4 text-white" aria-label={`${badges[n.key]} new`}>{badges[n.key]}</span>}
        </button>
      ))}
    </nav>
  );
}

/** Demo / developer controls. Collapsed to one small round button; everything technical (identity switching, recommendation mode,
 *  evaluation, maintenance, ids) only appears after "Demo mode" is switched on, so the ordinary product screens stay clean. */
export function PresenterDock() {
  const { state, me, setMode, signIn, signOut, go, page, resetActivity, deleteRegistered, demoMode, setDemoMode } = useSession();
  const [open, setOpen] = useState(false);
  const seg = (on: boolean) => `flex-1 rounded-full px-3 py-2 text-xs font-bold transition ${on ? "bg-lavender text-white" : "text-midnight hover:bg-lavender-soft"}`;
  const registered = state.identities.filter((i) => !i.synthetic && i.id === me.id); // other registered people are never listed here
  const synthetic = state.identities.filter((i) => i.synthetic);
  const mine = state.identities.find((i) => i.id === me.id);
  const switchTo = async (id: string) => { if (id && id !== me.id) { await signIn(id); const role = state.identities.find((i) => i.id === id)?.role ?? "student"; go(defaultPage(role)); } };
  return (
    <div className="fixed bottom-[68px] left-3 z-40 opacity-80 hover:opacity-100 focus-within:opacity-100 lg:bottom-4 lg:left-4" role="region" aria-label={tx("Demo controls")}>
      {open && (
        <div className="pop mb-2 max-h-[75vh] w-[320px] max-w-[calc(100vw-24px)] space-y-4 overflow-y-auto rounded-card border border-line bg-white p-4 shadow-soft">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 text-xs leading-snug text-muted" data-testid="demo-disclosure"><Info size={14} className="mr-1.5 inline-block align-text-bottom text-lavender" aria-hidden />{tx("Academic prototype: enter only fictional information. Identities are demo identities with")} <strong>{tx("no passwords: this is not secure authentication")}</strong>{tx(". Built-in profiles are synthetic and fictional. Default recommendations are rule-based. Optional AI features work only when an API key is configured on the server and are always labelled “Live AI”.")}</p>
            <button onClick={() => setOpen(false)} aria-label={tx("Close demo controls")} className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-cloud"><X size={14} /></button>
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-tile bg-cloud px-3 py-2.5 text-sm font-bold">
            Demo mode
            <input type="checkbox" role="switch" checked={demoMode} onChange={(e) => setDemoMode(e.target.checked)} className="h-5 w-5 accent-[#6850C9]" />
          </label>
          {demoMode && (<>
            <div>
              <p className="label mb-1.5">{tx("Your demo identity")}</p>
              <p className="rounded-tile bg-cloud px-3 py-2 text-sm"><strong>{me.firstName}</strong> · <span className="capitalize">{state.role}</span> · {mine?.synthetic ? "synthetic demo person" : "registered here"}<span className="mt-0.5 block break-all text-[11px] text-muted">id: {me.id}</span></p>
              <label className="mt-2 block text-xs font-semibold text-muted">Switch identity (does not log in, only changes who you act as)
                <select className="field mt-1 !py-2 text-xs" value={me.id} onChange={(e) => switchTo(e.target.value)} aria-label={tx("Switch demo identity")}>
                  {registered.length > 0 && <optgroup label={tx("You (registered profile)")}>{registered.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.role})</option>)}</optgroup>}
                  <optgroup label={tx("Synthetic demo people")}>{synthetic.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.role})</option>)}</optgroup>
                </select>
              </label>
              <button onClick={() => { signOut(); location.hash = "/register"; }} className="btn-ghost mt-2 w-full !px-3 !py-2 text-xs"><UserPlus size={14} aria-hidden />{tx("Register a new person")}</button>
            </div>
            <div>
              <p className="label mb-1.5">{tx("Recommendations")}</p>
              <div className="flex gap-1 rounded-full bg-cloud p-1" role="group" aria-label={tx("Recommendation mode")}>
                <button className={seg(state.mode === "baseline")} aria-pressed={state.mode === "baseline"} onClick={() => setMode("baseline")}>{tx("Baseline")}</button>
                <button className={seg(state.mode === "enhanced")} aria-pressed={state.mode === "enhanced"} onClick={() => setMode("enhanced")}>{tx("Enhanced Rules")}</button>
              </div>
              <p className="mt-1.5 text-[11px] text-muted">{tx("Enhanced Rules is rule-based: local weighted rules, not an AI model.")}</p>
            </div>
            <button onClick={() => go("evaluation")} className={`btn-ghost w-full !px-3 !py-2 text-xs ${page === "evaluation" ? "!bg-lavender-soft" : ""}`}><BarChart3 size={14} aria-hidden />{tx("Evaluation")}</button>
            <p className="rounded-tile bg-peach/50 p-2.5 text-[11px] leading-snug">{tx("With demo mode on, pending requests you sent to a")} <strong>{tx("synthetic")}</strong> {tx("profile show a “Simulate reply” button in My Connections. Replies are flagged as simulated and never count as real behaviour.")}</p>
            {state.demoMaintenance !== false && <details className="rounded-tile border border-line p-3">
              <summary className="cursor-pointer text-xs font-bold">{tx("Demo data maintenance")}</summary>
              <p className="mt-2 text-[11px] text-muted">{tx("Nothing here runs unless you confirm. Your profile is never changed by “Reset demo activity”.")}</p>
              <div className="mt-2 flex flex-col gap-2">
                <button className="btn-ghost !px-3 !py-2 text-xs" onClick={async () => { if (confirm("Reset demo activity?\n\nThis deletes ALL requests, connections, bookings, notifications, saves, passes and evaluation events for everyone. Profiles (synthetic and registered) are kept.")) { const r = await resetActivity(); if (r.ok) go(defaultPage(state.role)); } }}><RotateCcw size={14} aria-hidden />{tx("Reset demo activity")}</button>
                <button className="btn-ghost !px-3 !py-2 text-xs !text-red-700" onClick={async () => {
                  if (!confirm("Delete ALL registered users?\n\nThis permanently removes every profile created through registration, plus their requests, connections and bookings. Synthetic demo people are kept. This cannot be undone.")) return;
                  if (prompt("Type DELETE to confirm") !== "DELETE") return;
                  const r = await deleteRegistered();
                  if (r.ok && !registered.every((i) => i.id !== me.id)) { signOut(); }
                }}><Trash2 size={14} aria-hidden />{tx("Delete registered users")}</button>
              </div>
            </details>}
          </>)}
        </div>
      )}
      <button onClick={() => setOpen(!open)} aria-expanded={open}
        aria-label={`Demo controls${demoMode ? " (demo mode on)" : ""}: ${me.firstName}, ${state.role}, ${MODE_LABEL[state.mode]}`}
        className={`grid h-9 w-9 place-items-center rounded-full shadow-soft transition ${demoMode ? "bg-lavender text-white" : "bg-white/90 text-muted ring-1 ring-line hover:text-midnight"}`}>
        <SlidersHorizontal size={16} aria-hidden />
      </button>
    </div>
  );
}

export function Toast() {
  const { notice, dismissNotice } = useStore();
  if (!notice) return null;
  return (
    <div role={notice.kind === "error" ? "alert" : "status"} className={`pop fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-md items-start gap-3 rounded-tile border px-4 py-3 text-sm font-semibold shadow-soft ${notice.kind === "error" ? "border-red-200 bg-red-50 text-red-900" : "border-sage-dark/20 bg-sage"}`}>
      <span className="flex-1">{notice.text}</span>
      <button onClick={dismissNotice} aria-label={tx("Dismiss")} className="grid h-6 w-6 place-items-center rounded-full hover:bg-black/5"><X size={14} /></button>
    </div>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-3xl font-extrabold tracking-tight lg:text-4xl">{title}</h1>
      {sub && <p className="mt-1.5 text-base text-muted">{sub}</p>}
    </header>
  );
}

export const Empty = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <div className="rounded-card border-2 border-dashed border-lavender-soft bg-white/60 px-6 py-12 text-center">
    <p className="text-lg font-bold">{title}</p>
    <p className="mx-auto mt-1 max-w-md text-sm text-muted">{text}</p>
    {children && <div className="mt-5 flex justify-center gap-3">{children}</div>}
  </div>
);

export const SimBadge = ({ text = "Rule-based" }: { text?: string }) => (
  <span className="inline-flex items-center rounded-full bg-peach px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-midnight">{text}</span>
);

/** Marks built-in fictional people vs. people who registered locally. */
export const OriginTag = ({ synthetic, className = "" }: { synthetic: boolean; className?: string }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${synthetic ? "bg-white/90 text-muted" : "bg-sage text-sage-dark"} ${className}`}>{synthetic ? tx("Synthetic demo profile") : tx("Registered local profile")}</span>
);
