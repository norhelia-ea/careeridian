import { Check } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { Empty, PageTitle, SimBadge } from "../components/Shell";
import { SIMULATION_LABEL } from "../lib/aiProvider";
import { explainForPro } from "../lib/matching";
import { proById, studentById, useStore } from "../state/store";

export function Requests() {
  const { state, dispatch } = useStore();
  const pro = proById(state, state.actingProId);
  const reqs = state.requests.filter((r) => r.proId === pro.id);
  const pending = reqs.filter((r) => r.status === "pending").sort((a, b) => b.createdAt - a.createdAt);
  const reviewed = reqs.filter((r) => r.status !== "pending");
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const usedThisMonth = state.matches.filter((m) => m.proId === pro.id && m.createdAt >= monthStart).length;
  const full = usedThisMonth >= pro.monthlyCapacity;

  return (
    <div>
      <PageTitle title={pending.length ? "Someone wants to meet you!" : "No new requests"} sub="You decide who you meet and when." />
      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
        <span className="chip-plain">Acting as {pro.firstName} {pro.lastName} (demo)</span>
        <span className="chip-plain">{usedThisMonth} of {pro.monthlyCapacity} conversations this month</span>
        <label className="flex items-center gap-2 text-xs font-semibold text-muted">Switch professional
          <select className="rounded-full border border-lavender-soft bg-white px-3 py-1.5 text-xs font-bold text-midnight" value={pro.id} onChange={(e) => dispatch({ t: "actAs", proId: e.target.value })}>
            {state.pros.map((p) => <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>)}
          </select>
        </label>
      </div>
      {full && <p className="mb-5 rounded-tile bg-peach/60 p-4 text-sm font-semibold">You’ve reached your monthly capacity. Raise it in Availability whenever you’re ready to meet more people.</p>}

      {pending.length === 0 ? (
        <Empty title="You’re all caught up" text="When a student sends a request, you’ll review it here. Nothing happens unless you say yes." />
      ) : (
        <ul className="grid gap-5 xl:grid-cols-2">
          {pending.map((r) => {
            const s = studentById(state, r.studentId);
            const ex = explainForPro(s, pro);
            return (
              <li key={r.id} className="card slide-in space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar style={s.avatar} name={s.firstName} className="h-16 w-16 shrink-0 rounded-full" />
                  <div className="min-w-0">
                    <h2 className="text-2xl font-extrabold">{s.firstName}</h2>
                    <p className="text-sm font-semibold">{s.fieldOfStudy} student</p>
                    <p className="truncate text-xs text-muted">{s.university}</p>
                  </div>
                  {r.demoSeed && <span className="ml-auto rounded-full bg-peach px-2.5 py-0.5 text-[10px] font-extrabold uppercase">Demo request</span>}
                </div>
                <div><p className="label">Professional background</p><p className="mt-1 text-sm">{s.background}</p></div>
                <div><p className="label">Interests</p><ul className="mt-1.5 flex flex-wrap gap-2">{s.interests.map((i) => <li key={i} className="chip">{i}</li>)}</ul></div>
                <div><p className="label">Wants to learn about</p><p className="mt-1 text-sm">{s.wantsToLearn}</p></div>
                <div><p className="label">Languages</p><p className="mt-1 text-sm">{s.languages.join(" · ")}</p></div>
                <div className="rounded-tile bg-lavender-soft/50 p-4">
                  <p className="text-sm font-extrabold">Why you might connect</p>
                  <p className="mt-1 text-sm leading-relaxed">{ex.text}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-2"><SimBadge /><span className="text-[11px] text-muted">{SIMULATION_LABEL}</span></p>
                </div>
                <div className="flex gap-3">
                  <button className="btn-ghost flex-1" onClick={() => dispatch({ t: "respond", requestId: r.id, accept: false })}>Pass</button>
                  <button className="btn-primary flex-1" disabled={full} onClick={() => dispatch({ t: "respond", requestId: r.id, accept: true })}><Check size={16} aria-hidden />Accept</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {reviewed.length > 0 && (
        <section className="mt-10" aria-labelledby="rev">
          <h2 id="rev" className="label mb-3">Reviewed</h2>
          <ul className="space-y-2">
            {reviewed.map((r) => {
              const s = studentById(state, r.studentId);
              return <li key={r.id} className="card flex items-center gap-3 !p-3"><Avatar style={s.avatar} name={s.firstName} className="h-9 w-9 rounded-full" /><span className="text-sm font-semibold">{s.firstName}</span><span className="ml-auto text-xs text-muted">{r.status === "accepted" ? "Accepted" : "Passed"}</span></li>;
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TIMES = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "18:00"];

export function Availability() {
  const { state, dispatch } = useStore();
  const pro = proById(state, state.actingProId);
  const set = (patch: Partial<typeof pro>) => dispatch({ t: "updatePro", proId: pro.id, patch });
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  return (
    <div className="max-w-3xl">
      <PageTitle title="Availability" sub="You decide who you meet and when." />
      <div className="card space-y-7">
        <section>
          <h2 className="text-lg font-extrabold">Monthly conversation capacity</h2>
          <p className="text-sm text-muted">Circl. stops showing you as available once you reach this number each month.</p>
          <div className="mt-3 flex items-center gap-3">
            <button className="btn-ghost !h-11 !w-11 !p-0" aria-label="Decrease capacity" onClick={() => set({ monthlyCapacity: Math.max(1, pro.monthlyCapacity - 1) })}>−</button>
            <span className="w-10 text-center text-2xl font-extrabold" aria-live="polite">{pro.monthlyCapacity}</span>
            <button className="btn-ghost !h-11 !w-11 !p-0" aria-label="Increase capacity" onClick={() => set({ monthlyCapacity: Math.min(20, pro.monthlyCapacity + 1) })}>+</button>
            <span className="text-sm text-muted">conversations per month</span>
          </div>
        </section>
        <section>
          <h2 className="text-lg font-extrabold">Days you’re open</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Available days">
            {DAYS.map((d, i) => <button key={d} aria-pressed={pro.availabilityDays.includes(i)} onClick={() => set({ availabilityDays: toggle(pro.availabilityDays, i).sort() })} className={`rounded-full border px-4 py-2 text-sm font-bold ${pro.availabilityDays.includes(i) ? "border-lavender bg-lavender text-white" : "border-lavender-soft bg-white"}`}>{d}</button>)}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-extrabold">Time slots</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Time slots">
            {TIMES.map((t) => <button key={t} aria-pressed={pro.times.includes(t)} onClick={() => set({ times: toggle(pro.times, t).sort() })} className={`rounded-full border px-3.5 py-1.5 text-xs font-bold ${pro.times.includes(t) ? "border-lavender bg-lavender text-white" : "border-lavender-soft bg-white"}`}>{t}</button>)}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-extrabold">Free or paid</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="flex gap-1 rounded-full bg-cloud p-1" role="group" aria-label="Price type">
              <button aria-pressed={pro.price === 0} onClick={() => set({ price: 0 })} className={`rounded-full px-5 py-2 text-sm font-bold ${pro.price === 0 ? "bg-lavender text-white" : ""}`}>Free</button>
              <button aria-pressed={pro.price > 0} onClick={() => set({ price: pro.price || 15 })} className={`rounded-full px-5 py-2 text-sm font-bold ${pro.price > 0 ? "bg-lavender text-white" : ""}`}>Paid</button>
            </div>
            {pro.price > 0 && (
              <label className="flex items-center gap-2 text-sm font-semibold">$<input type="number" min={5} max={200} className="field !w-24" value={pro.price} onChange={(e) => set({ price: Math.max(5, Number(e.target.value) || 5) })} aria-label="Price in dollars" />per 20-minute chat</label>
            )}
          </div>
          <p className="mt-3 rounded-tile bg-cloud p-3 text-xs text-muted">Paid conversations are an unvalidated business hypothesis. Students are not assumed to be willing to pay, and no payment is processed in this prototype.</p>
        </section>
      </div>
    </div>
  );
}
