import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { PageTitle } from "../components/Shell";
import { useStore } from "../state/store";
import type { RecMode } from "../types";

const LIK = [
  ["relevance", "The people shown were relevant to me"],
  ["comfort", "I felt comfortable asking to connect"],
  ["pressure", "I felt pressure (5 = a lot)"],
  ["topicsUseful", "The conversation topics were useful"],
  ["repeatIntent", "I would use this again"],
] as const;

export default function Evaluation() {
  const { state, dispatch } = useStore();
  const [mode, setMode] = useState<RecMode>(state.mode);
  const [v, setV] = useState<Record<string, number>>({ relevance: 3, comfort: 3, pressure: 3, topicsUseful: 3, repeatIntent: 3 });
  const [comment, setComment] = useState("");
  const stats = useMemo(() => (["baseline", "ai"] as RecMode[]).map((m) => {
    const ev = state.events.filter((e) => e.mode === m);
    const c = (t: string) => ev.filter((e) => e.type === t).length;
    const first = (t: string) => ev.find((e) => e.type === t)?.at;
    const a = first("profile_viewed"), b = first("connection_requested");
    const resp = c("connection_accepted") + c("connection_passed");
    return { m, viewed: c("profile_viewed"), requested: c("connection_requested"), accepted: c("connection_accepted"), matches: c("match_created"), scheduled: c("coffee_chat_scheduled"), completed: c("coffee_chat_completed"),
      ttfc: a && b && b >= a ? Math.round((b - a) / 1000) : null, rate: resp ? Math.round((c("connection_accepted") / resp) * 100) : null };
  }), [state.events]);
  const surveys = state.surveys;
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ note: "Synthetic demo data. Not evidence of real-world performance.", events: state.events, surveys }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "circl-demo-evaluation.json"; a.click();
  };
  const sec = (x: number | null) => (x === null ? "n/a" : `${x}s`);
  return (
    <div>
      <PageTitle title="Evaluation" sub="Compare Baseline and AI-enhanced (simulated) during a demo session." />
      <p className="mb-6 rounded-tile bg-peach/60 p-4 text-sm font-semibold">Demo data only. These numbers come from one person clicking through synthetic profiles. They are not evidence that the product works. Real evidence needs real users.</p>
      <div className="card mb-8 overflow-x-auto !p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-cloud text-xs uppercase text-muted"><tr><th className="p-4">Metric</th><th className="p-4">Baseline</th><th className="p-4">AI-enhanced (simulated)</th></tr></thead>
          <tbody>
            {([["Profiles viewed", "viewed"], ["Connection requests", "requested"], ["Accepted", "accepted"], ["Matches", "matches"], ["Chats scheduled", "scheduled"], ["Chats completed", "completed"]] as const).map(([l, k]) => (
              <tr key={k} className="border-t border-lavender-soft"><td className="p-4 font-semibold">{l}</td>{stats.map((s) => <td key={s.m} className="p-4">{s[k]}</td>)}</tr>
            ))}
            <tr className="border-t border-lavender-soft"><td className="p-4 font-semibold">Time to first connection request</td>{stats.map((s) => <td key={s.m} className="p-4">{sec(s.ttfc)}</td>)}</tr>
            <tr className="border-t border-lavender-soft"><td className="p-4 font-semibold">Acceptance rate</td>{stats.map((s) => <td key={s.m} className="p-4">{s.rate === null ? "n/a" : `${s.rate}%`}</td>)}</tr>
            <tr className="border-t border-lavender-soft"><td className="p-4 font-semibold">Surveys submitted</td>{stats.map((s) => <td key={s.m} className="p-4">{surveys.filter((x) => x.mode === s.m).length}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <form className="card max-w-2xl space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const st = stats.find((s) => s.m === mode)!;
        dispatch({ t: "survey", survey: { mode, timeToRelevantSec: st.ttfc, relevance: v.relevance, comfort: v.comfort, pressure: v.pressure, topicsUseful: v.topicsUseful, repeatIntent: v.repeatIntent, comment } });
        setComment("");
      }}>
        <h2 className="text-xl font-extrabold">Quick survey</h2>
        <label className="block text-sm font-semibold">Mode you just tried
          <select className="field mt-1" value={mode} onChange={(e) => setMode(e.target.value as RecMode)}><option value="baseline">Baseline</option><option value="ai">AI-enhanced (simulated)</option></select>
        </label>
        {LIK.map(([k, l]) => (
          <fieldset key={k}><legend className="text-sm font-semibold">{l}</legend>
            <div className="mt-2 flex gap-2">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={v[k] === n} onClick={() => setV({ ...v, [k]: n })} className={`h-10 w-10 rounded-full border text-sm font-bold ${v[k] === n ? "border-lavender bg-lavender text-white" : "border-lavender-soft bg-white"}`}>{n}</button>)}</div>
          </fieldset>
        ))}
        <label className="block text-sm font-semibold">Comments<textarea className="field mt-1" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
        <div className="flex gap-3"><button className="btn-primary" type="submit">Submit survey</button><button type="button" className="btn-ghost" onClick={exportJson}><Download size={16} aria-hidden />Export JSON</button></div>
      </form>
    </div>
  );
}
