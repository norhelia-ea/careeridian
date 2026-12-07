import { Briefcase, ChevronDown, Compass, Languages, Lightbulb, Sparkles } from "lucide-react";
import { useI18n, tx } from "../lib/i18n";
import { SIMULATION_LABEL } from "../lib/aiProvider";
import { baselineReasons, baselineReasonsForPro, insightBullets, insightBulletsForPro } from "../lib/matching";
import type { Professional, RecMode, ScoredPro, ScoredStudent, Student } from "../types";
import { Avatar } from "./Avatar";
import { SimBadge } from "./Shell";

const iconFor = (t: string) => (/background/i.test(t) ? Briefcase : /speak/i.test(t) ? Languages : /help/i.test(t) ? Lightbulb : Compass);

interface Item { id: string; name: string; sub: string; avatar: Student["avatar"] }

function Panel({ name, mode, bullets, explanation, baseline, next, nextTitle, secondary }: { name: string; mode: RecMode; bullets: string[]; explanation: string | null; baseline: string; next: Item[]; nextTitle: string; secondary?: boolean }) {
  const { t } = useI18n();
  const Wrap = ({ children }: { children: React.ReactNode }) => secondary
    ? <details className="group rounded-card bg-lavender-soft/60 p-4" data-testid="rule-explanation"><summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-lavender-dark"><Sparkles size={16} aria-hidden />{t("why.secondary")}<ChevronDown size={15} className="ml-auto transition group-open:rotate-180" aria-hidden /></summary><div className="mt-3">{children}</div></details>
    : <section className="rounded-card bg-lavender-soft/60 p-5">{children}</section>;
  return (
    <aside className="space-y-4" aria-label={tx("Connection insight")}>
      <Wrap>
        {!secondary && <h2 className="flex items-center gap-2 text-sm font-bold text-lavender-dark"><Sparkles size={16} aria-hidden />{t("why.title", { name })}</h2>}
        {mode === "enhanced" && explanation ? (
          <>
            <p className="mt-2 text-2xl font-extrabold tracking-tight">{bullets.length > 1 ? t("why.common") : t("why.start")}</p>
            <ul className="mt-3 space-y-2.5">
              {bullets.map((b) => { const I = iconFor(b); return <li key={b} className="flex items-center gap-3 text-[15px]"><I size={18} className="shrink-0 text-lavender" aria-hidden />{b}</li>; })}
            </ul>
            <details className="group mt-3">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-lavender-dark">{t("why.full")}<ChevronDown size={15} className="transition group-open:rotate-180" aria-hidden /></summary>
              <p className="mt-2 text-sm leading-relaxed">{explanation}</p>
            </details>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">{t("why.both")} <SimBadge text={t("why.badge")} /></p>
            <p className="mt-1 text-[11px] text-muted">{tx(SIMULATION_LABEL)}</p>
          </>
        ) : (
          <>
            <p className="mt-2 text-xl font-extrabold tracking-tight">{tx("Shown by simple filters.")}</p>
            <p className="mt-2 text-[15px]">{baseline}</p>
            <p className="mt-2 text-xs text-muted">{tx("Baseline mode has no personalized explanation. Enhanced Rules, a rule-based mode, can be switched on from the demo controls.")}</p>
          </>
        )}
      </Wrap>
      <section className="rounded-card border border-line bg-white p-4">
        <h3 className="text-sm font-bold">{nextTitle}</h3>
        {next.length === 0 ? <p className="mt-2 text-sm text-muted">{tx("That’s everyone for now.")}</p> : (
          <ul className="mt-3 space-y-3">
            {next.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Avatar id={p.id} style={p.avatar} name={p.name} className="h-10 w-10 shrink-0 rounded-full" />
                <div className="min-w-0"><p className="truncate text-sm font-bold">{p.name}</p><p className="truncate text-xs text-muted">{p.sub}</p></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}

export function WhyPanel({ current, student, mode, next, secondary }: { current: ScoredPro; student: Student; mode: RecMode; next: ScoredPro[]; secondary?: boolean }) {
  const pro = current.pro;
  return <Panel name={pro.firstName} mode={mode} bullets={insightBullets(student, pro)} explanation={current.explanation?.text ?? null} baseline={baselineReasons(student, pro)}
    next={next.map(({ pro: p }: { pro: Professional }) => ({ id: p.id, name: `${p.firstName} ${p.lastName}`, sub: p.title, avatar: p.avatar }))} nextTitle={tx("More people to discover")} secondary={secondary} />;
}

export function WhyPanelPro({ current, pro, mode, next, secondary }: { current: ScoredStudent; pro: Professional; mode: RecMode; next: ScoredStudent[]; secondary?: boolean }) {
  const s = current.student;
  return <Panel name={s.firstName} mode={mode} bullets={insightBulletsForPro(s, pro)} explanation={current.explanation?.text ?? null} baseline={baselineReasonsForPro(s, pro)}
    next={next.map(({ student: x }) => ({ id: x.id, name: x.firstName, sub: x.fieldOfStudy || tx("Student"), avatar: x.avatar }))} nextTitle={tx("More students to meet")} secondary={secondary} />;
}
