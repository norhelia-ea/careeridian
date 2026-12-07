import { useEffect, useMemo, useState } from "react";
import { tx } from "../lib/i18n";
import { Download } from "lucide-react";
import { PageTitle } from "../components/Shell";
import { MODE_LABEL } from "../lib/aiProvider";
import { useSession } from "../state/store";
import type { RecMode } from "../types";

const LIK = [
  ["relevance", "The people shown were relevant to me"],
  ["comfort", "I felt comfortable asking to connect"],
  ["pressure", "I felt pressure (5 = a lot)"],
  ["topicsUseful", "The conversation topics were useful"],
  ["repeatIntent", "I would use this again"],
] as const;

export default function Evaluation() {
  const { state, dispatch, refresh } = useSession();
  useEffect(() => { void refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState<RecMode>(state.mode);
  const [v, setV] = useState<Record<string, number>>({ relevance: 3, comfort: 3, pressure: 3, topicsUseful: 3, repeatIntent: 3 });
  const [comment, setComment] = useState("");
  const stats = useMemo(() => (["baseline", "enhanced"] as RecMode[]).map((m) => {
    const ev = state.events.filter((e) => e.mode === m && !e.simulated); // genuine behaviour only; simulated replies are counted separately
    const c = (t: string) => ev.filter((e) => e.type === t).length;
    // time to first request: median over users of (their first request - their first profile view) within this mode
    const byUser = new Map<string, { v?: number; r?: number }>();
    for (const e of ev) {
      const u = byUser.get(e.userId ?? "?") ?? {};
      if (e.type === "profile_viewed" && u.v === undefined) u.v = e.at;
      if (e.type === "connection_requested" && u.r === undefined) u.r = e.at;
      byUser.set(e.userId ?? "?", u);
    }
    const gaps = [...byUser.values()].filter((u) => u.v !== undefined && u.r !== undefined && u.r >= u.v).map((u) => Math.round((u.r! - u.v!) / 1000)).sort((x, y) => x - y);
    const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
    const resp = c("connection_accepted") + c("connection_passed");
    return { m, viewed: c("profile_viewed"), requested: c("connection_requested"), accepted: c("connection_accepted"), matches: c("match_created"), scheduled: c("coffee_chat_scheduled"), completed: c("coffee_chat_completed"),
      ttfc: median, rate: resp ? Math.round((c("connection_accepted") / resp) * 100) : null };
  }), [state.events]);
  const simulatedCount = state.events.filter((e) => e.simulated).length;
  const surveys = state.surveys; // this identity's own submissions (events of type survey)
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ note: "Demo data. Not evidence of real-world performance.", modes: MODE_LABEL, events: state.events.filter((e) => !e.simulated), simulatedEvents: state.events.filter((e) => e.simulated), surveys }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "careeridian-demo-evaluation.json"; a.click();
  };
  const sec = (x: number | null) => (x === null ? "n/a" : `${x}s`);
  return (
    <div>
      <PageTitle title={tx("Evaluation")} sub={tx("Compare Baseline and Enhanced Rules (rule-based) during a demo session. Events are stored in the database for everyone using this prototype.")} />
      <p className="mb-6 rounded-tile bg-peach/60 p-4 text-sm font-semibold">Demo data only. Replies produced by the demo simulator are excluded from the table below ({simulatedCount} simulated event{simulatedCount === 1 ? "" : "s"} kept separately). These numbers come from a few people clicking through a prototype with synthetic profiles. They are not evidence that the product works. Real evidence needs real users.</p>
      <div className="card mb-8 overflow-x-auto !p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-cloud text-xs uppercase text-muted"><tr><th className="p-4">{tx("Metric")}</th><th className="p-4">{tx("Baseline")}</th><th className="p-4">{tx("Enhanced Rules (rule-based)")}</th></tr></thead>
          <tbody>
            {([["Profiles viewed", "viewed"], ["Connection requests", "requested"], ["Accepted", "accepted"], [tx("Connections"), "matches"], ["Chats scheduled", "scheduled"], ["Chats completed", "completed"]] as const).map(([l, k]) => (
              <tr key={k} className="border-t border-lavender-soft"><td className="p-4 font-semibold">{l}</td>{stats.map((s) => <td key={s.m} className="p-4">{s[k]}</td>)}</tr>
            ))}
            <tr className="border-t border-lavender-soft"><td className="p-4 font-semibold">{tx("Median time to first connection request")}</td>{stats.map((s) => <td key={s.m} className="p-4">{sec(s.ttfc)}</td>)}</tr>
            <tr className="border-t border-lavender-soft"><td className="p-4 font-semibold">{tx("Acceptance rate")}</td>{stats.map((s) => <td key={s.m} className="p-4">{s.rate === null ? "n/a" : `${s.rate}%`}</td>)}</tr>
            <tr className="border-t border-lavender-soft"><td className="p-4 font-semibold">{tx("Surveys submitted")}</td>{stats.map((s) => <td key={s.m} className="p-4">{surveys.filter((x) => x.mode === s.m).length}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <form className="card max-w-2xl space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const st = stats.find((s) => s.m === mode)!;
        void dispatch({ t: "survey", survey: { mode, timeToRelevantSec: st.ttfc, relevance: v.relevance, comfort: v.comfort, pressure: v.pressure, topicsUseful: v.topicsUseful, repeatIntent: v.repeatIntent, comment } });
        setComment("");
      }}>
        <h2 className="text-xl font-extrabold">{tx("Quick survey")}</h2>
        <label className="block text-sm font-semibold">Mode you just tried
          <select className="field mt-1" value={mode} onChange={(e) => setMode(e.target.value as RecMode)}><option value="baseline">{tx("Baseline")}</option><option value="enhanced">{tx("Enhanced Rules (rule-based)")}</option></select>
        </label>
        {LIK.map(([k, l]) => (
          <fieldset key={k}><legend className="text-sm font-semibold">{l}</legend>
            <div className="mt-2 flex gap-2">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={v[k] === n} onClick={() => setV({ ...v, [k]: n })} className={`h-10 w-10 rounded-full border text-sm font-bold ${v[k] === n ? "border-lavender bg-lavender text-white" : "border-lavender-soft bg-white"}`}>{n}</button>)}</div>
          </fieldset>
        ))}
        <label className="block text-sm font-semibold">{tx("Comments")}<textarea className="field mt-1" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
        <div className="flex gap-3"><button className="btn-primary" type="submit">{tx("Submit survey")}</button><button type="button" className="btn-ghost" onClick={exportJson}><Download size={16} aria-hidden />{tx("Export JSON")}</button></div>
      </form>
    </div>
  );
}
