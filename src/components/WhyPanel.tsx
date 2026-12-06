import { Briefcase, ChevronDown, Compass, Languages, Lightbulb, Sparkles } from "lucide-react";
import { SIMULATION_LABEL } from "../lib/aiProvider";
import { baselineReasons, insightBullets } from "../lib/matching";
import type { Professional, ScoredPro, Student } from "../types";
import { Avatar } from "./Avatar";
import { SimBadge } from "./Shell";

const iconFor = (t: string) => (/background/i.test(t) ? Briefcase : /speak/i.test(t) ? Languages : /help/i.test(t) ? Lightbulb : Compass);

export function WhyPanel({ current, student, mode, next }: { current: ScoredPro; student: Student; mode: "baseline" | "ai"; next: ScoredPro[] }) {
  const pro = current.pro;
  const bullets = insightBullets(student, pro);
  return (
    <aside className="space-y-4" aria-label="Connection insight">
      <section className="rounded-card bg-lavender-soft/60 p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-lavender-dark"><Sparkles size={16} aria-hidden />Why {pro.firstName}?</h2>
        {mode === "ai" && current.explanation ? (
          <>
            <p className="mt-2 text-2xl font-extrabold tracking-tight">{bullets.length > 1 ? "You have a lot in common." : "A good place to start."}</p>
            <ul className="mt-3 space-y-2.5">
              {bullets.map((b) => { const I = iconFor(b); return <li key={b} className="flex items-center gap-3 text-[15px]"><I size={18} className="shrink-0 text-lavender" aria-hidden />{b}</li>; })}
            </ul>
            <details className="group mt-3">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-lavender-dark">See full explanation<ChevronDown size={15} className="transition group-open:rotate-180" aria-hidden /></summary>
              <p className="mt-2 text-sm leading-relaxed">{current.explanation.text}</p>
            </details>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">Based on your profiles <SimBadge text="Simulated insight" /></p>
            <p className="mt-1 text-[11px] text-muted">{SIMULATION_LABEL}</p>
          </>
        ) : (
          <>
            <p className="mt-2 text-xl font-extrabold tracking-tight">Shown by simple filters.</p>
            <p className="mt-2 text-[15px]">{baselineReasons(student, pro)}</p>
            <p className="mt-2 text-xs text-muted">Baseline mode has no personalized explanation. Switch to AI (simulated) in the demo controls to compare.</p>
          </>
        )}
      </section>

      <section className="rounded-card border border-line bg-white p-4">
        <h3 className="text-sm font-bold">More people to discover</h3>
        {next.length === 0 ? <p className="mt-2 text-sm text-muted">That’s everyone for now.</p> : (
          <ul className="mt-3 space-y-3">
            {next.map(({ pro: p }: { pro: Professional }) => (
              <li key={p.id} className="flex items-center gap-3">
                <Avatar style={p.avatar} photo={p.photo} name={p.firstName} className="h-10 w-10 shrink-0 rounded-full" />
                <div className="min-w-0"><p className="truncate text-sm font-bold">{p.firstName} {p.lastName}</p><p className="truncate text-xs text-muted">{p.title}</p></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
