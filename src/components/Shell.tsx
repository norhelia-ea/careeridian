import { BarChart3, Bookmark, Calendar, Coffee, Compass, Inbox, Info, RotateCcw, SlidersHorizontal, Trash2, User, UserPlus, Users, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { MODE_LABEL } from "../lib/aiProvider";
import { useSession, useStore } from "../state/store";
import type { Role } from "../types";

export const Logo = ({ light = false, size = "text-2xl" }: { light?: boolean; size?: string }) => (
  <span className={`font-extrabold tracking-tight ${size} ${light ? "text-white" : "text-lavender"}`}>circl.</span>
);

interface NavItem { key: string; label: string; short: string; icon: ReactNode }
const ic = (C: typeof Compass) => <C size={20} aria-hidden />;

export const NAV: Record<Role, NavItem[]> = {
  student: [
    { key: "discover", label: "Discover", short: "Discover", icon: ic(Compass) },
    { key: "matches", label: "My Matches", short: "Matches", icon: ic(Users) },
    { key: "chats", label: "Coffee Chats", short: "Chats", icon: ic(Coffee) },
    { key: "saved", label: "Saved", short: "Saved", icon: ic(Bookmark) },
    { key: "profile", label: "Profile", short: "Profile", icon: ic(User) },
  ],
  professional: [
    { key: "discover", label: "Discover", short: "Discover", icon: ic(Compass) },
    { key: "requests", label: "Requests", short: "Requests", icon: ic(Inbox) },
    { key: "matches", label: "My Matches", short: "Matches", icon: ic(Users) },
    { key: "chats", label: "Coffee Chats", short: "Chats", icon: ic(Coffee) },
    { key: "availability", label: "Availability", short: "Hours", icon: ic(Calendar) },
    { key: "profile", label: "Profile", short: "Profile", icon: ic(User) },
  ],
};
export const defaultPage = (r: Role) => NAV[r][0].key;

export function TopNav({ page }: { page: string }) {
  const { state, me, go } = useSession();
  const role = state.role;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 lg:px-8">
        <button onClick={() => go(defaultPage(role))} aria-label="Circl. home"><Logo size="text-[28px]" /></button>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {NAV[role].map((n) => (
            <button key={n.key} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${page === n.key ? "bg-lavender-soft text-lavender-dark" : "text-muted hover:text-midnight"}`}>{n.label}</button>
          ))}
        </nav>
        <button onClick={() => go("profile")} className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 hover:bg-cloud" aria-label={`${me.firstName}, open profile`}>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-lavender-soft text-sm font-extrabold text-lavender-dark">{me.firstName[0]}</span>
          <span className="hidden text-sm font-bold sm:block">{me.firstName}</span>
        </button>
      </div>
    </header>
  );
}

export function BottomNav({ page }: { page: string }) {
  const { state, go } = useSession();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white px-1 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main navigation">
      {NAV[state.role].map((n) => (
        <button key={n.key} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}
          className={`flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold ${page === n.key ? "text-lavender" : "text-muted"}`}>
          {n.icon}<span className="max-w-full truncate">{n.short}</span>
        </button>
      ))}
    </nav>
  );
}

/** Compact presenter toolbar: demo identity, recommendation mode, evaluation and explicit demo-data maintenance. Keeps the product UI clean. */
export function PresenterDock() {
  const { state, me, setMode, signIn, signOut, go, page, resetActivity, deleteRegistered } = useSession();
  const [open, setOpen] = useState(false);
  const seg = (on: boolean) => `flex-1 rounded-full px-3 py-2 text-xs font-bold transition ${on ? "bg-lavender text-white" : "text-midnight hover:bg-lavender-soft"}`;
  const registered = state.identities.filter((i) => !i.synthetic);
  const synthetic = state.identities.filter((i) => i.synthetic);
  const mine = state.identities.find((i) => i.id === me.id);
  const switchTo = async (id: string) => { if (id && id !== me.id) { await signIn(id); const role = state.identities.find((i) => i.id === id)?.role ?? "student"; go(defaultPage(role)); } };
  return (
    <div className="fixed bottom-[68px] right-3 z-40 lg:bottom-4 lg:left-4 lg:right-auto" role="region" aria-label="Presenter controls">
      {open && (
        <div className="pop mb-2 ml-auto max-h-[75vh] w-[320px] max-w-[calc(100vw-24px)] space-y-4 overflow-y-auto rounded-card border border-line bg-white p-4 shadow-soft lg:ml-0">
          <div className="flex items-start justify-between gap-3">
            <p className="flex gap-2 text-xs leading-snug text-muted"><Info size={14} className="mt-0.5 shrink-0 text-lavender" aria-hidden />Local prototype. Identities are local demo identities with <strong>no passwords: this is not secure authentication</strong>. Built-in profiles are synthetic. Enhanced Rules are simulated; no AI model is connected.</p>
            <button onClick={() => setOpen(false)} aria-label="Close presenter controls" className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-cloud"><X size={14} /></button>
          </div>
          <div>
            <p className="label mb-1.5">Your demo identity</p>
            <p className="rounded-tile bg-cloud px-3 py-2 text-sm"><strong>{me.firstName}</strong> · <span className="capitalize">{state.role}</span> · {mine?.synthetic ? "synthetic demo person" : "registered here"}<span className="mt-0.5 block break-all text-[11px] text-muted">id: {me.id}</span></p>
            <label className="mt-2 block text-xs font-semibold text-muted">Switch identity (does not log in, only changes who you act as)
              <select className="field mt-1 !py-2 text-xs" value={me.id} onChange={(e) => switchTo(e.target.value)} aria-label="Switch demo identity">
                <optgroup label="Registered on this computer">{registered.length ? registered.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.role})</option>) : <option disabled>None</option>}</optgroup>
                <optgroup label="Synthetic demo people">{synthetic.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.role})</option>)}</optgroup>
              </select>
            </label>
            <button onClick={() => { signOut(); location.hash = "/register"; }} className="btn-ghost mt-2 w-full !px-3 !py-2 text-xs"><UserPlus size={14} aria-hidden />Register a new person</button>
          </div>
          <div>
            <p className="label mb-1.5">Recommendations</p>
            <div className="flex gap-1 rounded-full bg-cloud p-1" role="group" aria-label="Recommendation mode">
              <button className={seg(state.mode === "baseline")} aria-pressed={state.mode === "baseline"} onClick={() => setMode("baseline")}>Baseline</button>
              <button className={seg(state.mode === "enhanced")} aria-pressed={state.mode === "enhanced"} onClick={() => setMode("enhanced")}>Enhanced Rules</button>
            </div>
            <p className="mt-1.5 text-[11px] text-muted">Enhanced Rules is simulated: local weighted rules, not an AI model.</p>
          </div>
          <button onClick={() => go("evaluation")} className={`btn-ghost w-full !px-3 !py-2 text-xs ${page === "evaluation" ? "!bg-lavender-soft" : ""}`}><BarChart3 size={14} aria-hidden />Evaluation</button>
          <details className="rounded-tile border border-line p-3">
            <summary className="cursor-pointer text-xs font-bold">Demo data maintenance</summary>
            <p className="mt-2 text-[11px] text-muted">Nothing here runs unless you confirm. Your profile is never changed by “Reset demo activity”.</p>
            <div className="mt-2 flex flex-col gap-2">
              <button className="btn-ghost !px-3 !py-2 text-xs" onClick={async () => { if (confirm("Reset demo activity?\n\nThis deletes ALL requests, matches, bookings, saves, passes and evaluation events for everyone. Profiles (synthetic and registered) are kept.")) { const r = await resetActivity(); if (r.ok) go(defaultPage(state.role)); } }}><RotateCcw size={14} aria-hidden />Reset demo activity</button>
              <button className="btn-ghost !px-3 !py-2 text-xs !text-red-700" onClick={async () => {
                if (!confirm("Delete ALL registered users?\n\nThis permanently removes every profile created through registration, plus their requests, matches and bookings. Synthetic demo people are kept. This cannot be undone.")) return;
                if (prompt("Type DELETE to confirm") !== "DELETE") return;
                const r = await deleteRegistered();
                if (r.ok && !registered.every((i) => i.id !== me.id)) { signOut(); }
              }}><Trash2 size={14} aria-hidden />Delete registered users</button>
            </div>
          </details>
        </div>
      )}
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Presenter controls: ${me.firstName}, ${state.role}, ${MODE_LABEL[state.mode]}`} className="ml-auto flex h-11 w-11 items-center justify-center gap-2 rounded-full bg-midnight text-xs font-bold text-white shadow-soft lg:h-auto lg:w-auto lg:py-2 lg:pl-3 lg:pr-4">
        <SlidersHorizontal size={16} aria-hidden /><span className="hidden lg:inline">Demo · {me.firstName} ({state.role === "student" ? "Student" : "Professional"}) · {state.mode === "enhanced" ? "Enhanced Rules" : "Baseline"}</span>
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
      <button onClick={dismissNotice} aria-label="Dismiss" className="grid h-6 w-6 place-items-center rounded-full hover:bg-black/5"><X size={14} /></button>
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

export const SimBadge = ({ text = "Simulated explanation" }: { text?: string }) => (
  <span className="inline-flex items-center rounded-full bg-peach px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-midnight">{text}</span>
);

/** Marks built-in fictional people vs. people who registered locally. */
export const OriginTag = ({ synthetic, className = "" }: { synthetic: boolean; className?: string }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${synthetic ? "bg-white/90 text-muted" : "bg-sage text-sage-dark"} ${className}`}>{synthetic ? "Synthetic demo profile" : "Registered local profile"}</span>
);
