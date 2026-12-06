import { useEffect, useState } from "react";
import { Copy, RefreshCw, Sparkles } from "lucide-react";
import { conversationTopics, genericTopics, type Lang } from "../lib/coach";
import { SIMULATION_LABEL } from "../lib/aiProvider";
import { proById, studentById, useSession } from "../state/store";
import type { Match } from "../types";
import { SimBadge } from "./Shell";

export function CoachPanel({ match }: { match: Match }) {
  const { state, dispatch } = useSession();
  const [lang, setLang] = useState<Lang>(() => { const v = state.role === "student" ? studentById(state, match.studentId) : proById(state, match.proId); return (v.preferredLanguage || v.languages[0]) === "Spanish" ? "es" : "en"; });
  const [copied, setCopied] = useState(false);
  const stu = studentById(state, match.studentId);
  const pro = proById(state, match.proId);
  useEffect(() => { void dispatch({ t: "topicsViewed", matchId: match.id }); }, [match.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ai = state.mode === "enhanced";
  const topics = ai ? conversationTopics(stu, pro, match.coachVariant, lang) : genericTopics(lang);
  const copy = async () => {
    try { await navigator.clipboard.writeText(topics.map((t, i) => `${i + 1}. ${t}`).join("\n")); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable */ }
  };
  return (
    <section className="rounded-tile border border-lavender-soft bg-lavender-soft/40 p-5" aria-label="Conversation coach">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-extrabold"><Sparkles size={17} className="text-lavender" aria-hidden />Make the most of your coffee chat.</h3>
        <div className="flex items-center gap-1 rounded-full bg-white p-1 text-xs font-bold" role="group" aria-label="Language">
          {(["en", "es"] as const).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`rounded-full px-3 py-1 ${lang === l ? "bg-lavender text-white" : "text-midnight"}`}>{l === "en" ? "English" : "Español"}</button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-muted">{ai ? "Three different questions built from both profiles. Use them as a starting point, not a script." : "Baseline mode shows general-purpose topics. Switch on Enhanced Rules (rule-based) in the demo controls for personalized ones."}</p>
      <ol className="mt-4 space-y-2.5">
        {topics.map((t, i) => (
          <li key={t} className="flex gap-3 rounded-tile bg-white p-3.5 text-[15px]"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-soft text-xs font-extrabold text-lavender-dark">{i + 1}</span>{t}</li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {ai && <button className="btn-ghost !px-4 !py-2" onClick={() => dispatch({ t: "regen", matchId: match.id })}><RefreshCw size={14} aria-hidden />Regenerate</button>}
        <button className="btn-ghost !px-4 !py-2" onClick={copy}><Copy size={14} aria-hidden />{copied ? "Copied" : "Copy topics"}</button>
        {ai && <><SimBadge text="Rule-based, not live AI" /><span className="text-[11px] text-muted">{SIMULATION_LABEL}</span></>}
      </div>
    </section>
  );
}
