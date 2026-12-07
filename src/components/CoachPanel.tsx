import { useEffect, useRef, useState } from "react";
import { Copy, Loader2, RefreshCw, Sparkles } from "lucide-react";
import type { AIStatus, CoachResult } from "../api";
import { api } from "../api";
import { useI18n, tx } from "../lib/i18n";
import { conversationTopics, genericTopics, type Lang } from "../lib/coach";
import { SIMULATION_LABEL } from "../lib/aiProvider";
import { proById, studentById, useSession } from "../state/store";
import type { Match } from "../types";
import { SimBadge } from "./Shell";

export function CoachPanel({ match }: { match: Match }) {
  const { state, dispatch } = useSession();
  const [lang, setLang] = useState<Lang>(() => { const v = state.role === "student" ? studentById(state, match.studentId) : proById(state, match.proId); return (v.preferredLanguage || v.languages[0]) === "Spanish" ? "es" : "en"; });
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [res, setRes] = useState<{ lang: Lang; r: CoachResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => { api.aiStatus().then(setStatus).catch(() => setStatus(null)); }, []);
  const generate = async (refresh: boolean) => {
    if (lock.current || !state.me.id) return;           // one request at a time; never automatic
    lock.current = true; setBusy(true);
    try { setRes({ lang, r: await api.coachGenerate(state.me.id, { matchId: match.id, lang, refresh }) }); }
    catch (e) { setRes({ lang, r: { available: false, kind: "network", message: (e as Error).message, label: "rule_based_fallback" } }); }
    finally { lock.current = false; setBusy(false); }
  };
  const live = res && res.lang === lang ? res.r : null;       // a result is tied to the language it was written in
  const stu = studentById(state, match.studentId);
  const pro = proById(state, match.proId);
  useEffect(() => { void dispatch({ t: "topicsViewed", matchId: match.id }); }, [match.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ai = state.mode === "enhanced";
  const topics = ai ? conversationTopics(stu, pro, match.coachVariant, lang) : genericTopics(lang);
  const hasAi = !!live?.available;
  const activeQuestions = hasAi && live?.available ? live.questions.map((q) => q.text) : topics;   // Copy always copies what is on screen as the active set
  const copy = async () => {
    try { await navigator.clipboard.writeText(activeQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable */ }
  };
  const [showRules, setShowRules] = useState(false);
  const rulesOpen = showRules || !hasAi;                       // rule-based questions are the main content only until an AI result exists
  const coachOn = !!status?.features.coach.available;
  return (
    <section className="rounded-tile border border-lavender-soft bg-lavender-soft/40 p-5" aria-label={tx("Conversation coach")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-extrabold"><Sparkles size={17} className="text-lavender" aria-hidden />{tx("Make the most of your coffee chat.")}</h3>
        <div className="flex items-center gap-1 rounded-full bg-white p-1 text-xs font-bold" role="group" aria-label={tx("Language")}>
          {(["en", "es"] as const).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`rounded-full px-3 py-1 ${lang === l ? "bg-lavender text-white" : "text-midnight"}`}>{l === "en" ? "English" : "Español"}</button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-tile border border-lavender/40 bg-white p-4" data-testid="coach-live">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-extrabold">{hasAi ? t("co.aiTitle") : t("co.title")}</p>
          {live?.available && <span className="rounded-full bg-lavender-soft px-2.5 py-0.5 text-xs font-bold text-lavender-dark" data-testid="coach-label">{live.label === "cached_ai" ? t("label.cached") : t("label.live")}</span>}
          {live && !live.available && <span className="rounded-full bg-cloud px-2.5 py-0.5 text-xs font-bold text-muted" data-testid="coach-label">{t("label.fallback")}</span>}
          {coachOn ? (
            <button className="btn-ghost !px-4 !py-2" disabled={busy} onClick={() => void generate(hasAi)} data-testid="coach-generate">{busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} aria-hidden />}{hasAi ? t("co.again") : t("co.btn")}</button>
          ) : <span className="text-xs text-muted" data-testid="coach-off">{status?.features.coach.reason === "budget" ? t("co.offBudget") : t("co.offNoKey")}</span>}
        </div>
        <p className="mt-1 text-xs text-muted">{hasAi ? t("co.noteAgain") : t("co.note")}</p>
        {live && !live.available && <p role="alert" className="mt-3 rounded-tile bg-peach/60 p-3 text-sm font-semibold" data-testid="coach-fallback">{live.message} {t("co.fallbackNote")}</p>}
        {live?.available && (
          <div className="mt-3 space-y-3" data-testid="coach-result">
            <p className="text-sm"><b>{t("co.objective")}</b> {live.objective}</p>
            <ol className="space-y-2">{live.questions.map((q, i) => <li key={i} className="rounded-tile bg-cloud p-3 text-[15px]"><span className="font-semibold">{i + 1}. {q.text}</span>{q.why && <span className="mt-1 block text-xs text-muted">{t("co.why")} {q.why}</span>}</li>)}</ol>
            <p className="text-sm"><b>{t("co.opening")}</b> “{live.opening}”</p>
            <p className="text-[11px] text-muted">{t("co.ownIt")}</p>
          </div>
        )}
      </div>

      <div className="mt-4">
        {hasAi && <button type="button" className="text-sm font-semibold text-lavender hover:underline" aria-expanded={rulesOpen} onClick={() => setShowRules(!showRules)} data-testid="coach-rules-toggle">{rulesOpen ? t("co.hideRules") : t("co.showRules")}</button>}
        {rulesOpen && (
          <div data-testid="coach-rules">
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-muted">{t("co.ruleSection")}</p>
            <p className="mt-1 text-sm text-muted">{ai ? tx("Three different questions built from both profiles. Use them as a starting point, not a script.") : tx("Baseline mode shows general-purpose topics. Switch on Enhanced Rules (rule-based) in the demo controls for personalized questions.")}</p>
            <ol className="mt-3 space-y-2.5">
              {topics.map((q, i) => (
                <li key={q} className="flex gap-3 rounded-tile bg-white p-3.5 text-[15px]"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-soft text-xs font-extrabold text-lavender-dark">{i + 1}</span>{q}</li>
              ))}
            </ol>
            {ai && <div className="mt-3 flex flex-wrap items-center gap-2"><SimBadge text={tx("Rule-based, not live AI")} /><span className="text-[11px] text-muted">{tx(SIMULATION_LABEL)}</span></div>}
          </div>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {ai && rulesOpen && !hasAi && <button className="btn-ghost !px-4 !py-2" onClick={() => dispatch({ t: "regen", matchId: match.id })}><RefreshCw size={14} aria-hidden />{tx("Regenerate")}</button>}
        <button className="btn-ghost !px-4 !py-2" onClick={copy} data-testid="coach-copy"><Copy size={14} aria-hidden />{copied ? tx("Copied") : hasAi ? t("co.copyAi") : tx("Copy topics")}</button>
      </div>
    </section>
  );
}
