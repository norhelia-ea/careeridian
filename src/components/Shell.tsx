import { BarChart3, Bookmark, Calendar, Coffee, Compass, Inbox, Info, RotateCcw, SlidersHorizontal, User, Users, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { proById, useStore } from "../state/store";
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
    { key: "requests", label: "Requests", short: "Requests", icon: ic(Inbox) },
    { key: "matches", label: "My Matches", short: "Matches", icon: ic(Users) },
    { key: "chats", label: "Coffee Chats", short: "Chats", icon: ic(Coffee) },
    { key: "availability", label: "Availability", short: "Hours", icon: ic(Calendar) },
    { key: "profile", label: "Profile", short: "Profile", icon: ic(User) },
  ],
};
export const defaultPage = (r: Role) => NAV[r][0].key;

export function TopNav({ page }: { page: string }) {
  const { state, me, go } = useStore();
  const role = state.role;
  const pro = proById(state, state.actingProId);
  const name = role === "student" ? me.firstName : pro.firstName;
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
        <button onClick={() => go("profile")} className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 hover:bg-cloud" aria-label={`${name}, open profile`}>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-lavender-soft text-sm font-extrabold text-lavender-dark">{name[0]}</span>
          <span className="hidden text-sm font-bold sm:block">{name}</span>
        </button>
      </div>
    </header>
  );
}

export function BottomNav({ page }: { page: string }) {
  const { state, go } = useStore();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white px-2 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main navigation">
      {NAV[state.role].map((n) => (
        <button key={n.key} onClick={() => go(n.key)} aria-current={page === n.key ? "page" : undefined}
          className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${page === n.key ? "text-lavender" : "text-muted"}`}>
          {n.icon}{n.short}
        </button>
      ))}
    </nav>
  );
}

/** Compact presenter toolbar: role switcher, recommendation mode, evaluation, reset. Keeps the product UI clean. */
export function PresenterDock() {
  const { state, dispatch, go, page } = useStore();
  const [open, setOpen] = useState(false);
  const seg = (on: boolean) => `flex-1 rounded-full px-3 py-2 text-xs font-bold transition ${on ? "bg-lavender text-white" : "text-midnight hover:bg-lavender-soft"}`;
  return (
    <div className="fixed bottom-[68px] right-3 z-40 lg:bottom-4 lg:left-4 lg:right-auto" role="region" aria-label="Presenter controls">
      {open && (
        <div className="pop mb-2 ml-auto w-[300px] max-w-[calc(100vw-24px)] lg:ml-0 space-y-4 rounded-card border border-line bg-white p-4 shadow-soft">
          <div className="flex items-start justify-between gap-3">
            <p className="flex gap-2 text-xs leading-snug text-muted"><Info size={14} className="mt-0.5 shrink-0 text-lavender" aria-hidden />Demo prototype. Profiles, requests and bookings are synthetic. AI-enhanced mode is simulated.</p>
            <button onClick={() => setOpen(false)} aria-label="Close presenter controls" className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-cloud"><X size={14} /></button>
          </div>
          <div>
            <p className="label mb-1.5">View as</p>
            <div className="flex gap-1 rounded-full bg-cloud p-1" role="group" aria-label="Demo role">
              <button className={seg(state.role === "student")} aria-pressed={state.role === "student"} onClick={() => { dispatch({ t: "role", role: "student" }); go("discover"); }}>Student</button>
              <button className={seg(state.role === "professional")} aria-pressed={state.role === "professional"} onClick={() => { dispatch({ t: "role", role: "professional" }); go("requests"); }}>Professional</button>
            </div>
          </div>
          <div>
            <p className="label mb-1.5">Recommendations</p>
            <div className="flex gap-1 rounded-full bg-cloud p-1" role="group" aria-label="Recommendation mode">
              <button className={seg(state.mode === "baseline")} aria-pressed={state.mode === "baseline"} onClick={() => dispatch({ t: "mode", mode: "baseline" })}>Baseline</button>
              <button className={seg(state.mode === "ai")} aria-pressed={state.mode === "ai"} onClick={() => dispatch({ t: "mode", mode: "ai" })}>AI (simulated)</button>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => go("evaluation")} className={`btn-ghost flex-1 !px-3 !py-2 text-xs ${page === "evaluation" ? "!bg-lavender-soft" : ""}`}><BarChart3 size={14} aria-hidden />Evaluation</button>
            <button onClick={() => { if (confirm("Start over? This returns to the sign-up and restores the original synthetic data.")) { dispatch({ t: "reset" }); location.hash = ""; } }} className="btn-ghost flex-1 !px-3 !py-2 text-xs"><RotateCcw size={14} aria-hidden />Start over</button>
          </div>
        </div>
      )}
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Presenter controls: ${state.role}, ${state.mode === "ai" ? "AI simulated" : "baseline"}`} className="ml-auto flex h-11 w-11 items-center justify-center gap-2 rounded-full bg-midnight text-xs font-bold text-white shadow-soft lg:h-auto lg:w-auto lg:py-2 lg:pl-3 lg:pr-4">
        <SlidersHorizontal size={16} aria-hidden /><span className="hidden lg:inline">Demo · {state.role === "student" ? "Student" : "Professional"} · {state.mode === "ai" ? "AI simulated" : "Baseline"}</span>
      </button>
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
