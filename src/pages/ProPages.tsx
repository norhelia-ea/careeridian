import { Check } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { DayPicker, TimePicker } from "../components/forms";
import { Empty, OriginTag, PageTitle, SimBadge } from "../components/Shell";
import { SIMULATION_LABEL } from "../lib/aiProvider";
import { usedThisMonth } from "../lib/capacity";
import { explainForPro } from "../lib/matching";
import { studentById, useSession } from "../state/store";

export function Requests() {
  const { state, dispatch, pro: me } = useSession();
  const pro = me!;
  const incoming = state.requests.filter((r) => r.initiatedBy === "student" && r.status === "pending").sort((a, b) => b.createdAt - a.createdAt);
  const sent = state.requests.filter((r) => r.initiatedBy === "professional" && r.status === "pending");
  const reviewed = state.requests.filter((r) => r.status !== "pending");
  const used = usedThisMonth(state.matches, pro.id);
  const full = used >= pro.monthlyCapacity;

  return (
    <div>
      <PageTitle title={incoming.length ? "Someone wants to meet you!" : "No new requests"} sub="You decide who you meet and when." />
      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
        <span className="chip-plain">{used} of {pro.monthlyCapacity} conversations this month</span>
      </div>
      {full && <p className="mb-5 rounded-tile bg-peach/60 p-4 text-sm font-semibold">You’ve reached your monthly capacity. New matches are paused. Raise it in Availability whenever you’re ready to meet more people.</p>}

      {incoming.length === 0 ? (
        <Empty title="You’re all caught up" text="When a student sends a request, you’ll review it here. Nothing happens unless you say yes." />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
          {incoming.map((r) => {
            const s = studentById(state, r.studentId);
            const ex = explainForPro(s, pro);
            return (
              <li key={r.id} className="card slide-in space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar id={s.id} style={s.avatar} name={s.firstName} className="h-16 w-16 shrink-0 rounded-full" />
                  <div className="min-w-0">
                    <h2 className="text-2xl font-extrabold">{s.firstName}</h2>
                    <p className="text-sm font-semibold">{s.fieldOfStudy || "Student"}</p>
                    <p className="truncate text-xs text-muted">{s.university}</p>
                  </div>
                  <span className="ml-auto flex flex-col items-end gap-1">{r.demoSeed && <span className="rounded-full bg-peach px-2.5 py-0.5 text-[10px] font-extrabold uppercase">Demo request</span>}<OriginTag synthetic={s.synthetic} className="!bg-cloud" /></span>
                </div>
                {s.background && <div><p className="label">Professional background</p><p className="mt-1 text-sm">{s.background}</p></div>}
                <div><p className="label">Interests</p><ul className="mt-1.5 flex flex-wrap gap-2">{s.interests.map((i) => <li key={i} className="chip">{i}</li>)}</ul></div>
                {s.specialties.length > 0 && <div><p className="label">Specialties</p><ul className="mt-1 flex flex-wrap gap-1.5">{s.specialties.map((c) => <li key={c} className="chip-plain">{c}</li>)}</ul></div>}
                {s.wantsToLearn && <div><p className="label">Wants to learn about</p><p className="mt-1 text-sm">{s.wantsToLearn}</p></div>}
                {s.networkingObjectives && <div><p className="label">Networking objectives</p><p className="mt-1 text-sm">{s.networkingObjectives}</p></div>}
                <div><p className="label">Languages</p><p className="mt-1 text-sm">{s.languages.join(" · ")}</p></div>
                {state.mode === "enhanced" && (
                  <div className="rounded-tile bg-lavender-soft/50 p-4">
                    <p className="text-sm font-extrabold">Why you might connect</p>
                    <p className="mt-1 text-sm leading-relaxed">{ex.text}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2"><SimBadge /><span className="text-[11px] text-muted">{SIMULATION_LABEL}</span></p>
                  </div>
                )}
                <div className="flex gap-3">
                  <button className="btn-ghost flex-1" onClick={() => dispatch({ t: "respond", requestId: r.id, accept: false })}>Pass</button>
                  <button className="btn-primary flex-1" disabled={full} onClick={() => dispatch({ t: "respond", requestId: r.id, accept: true })}><Check size={16} aria-hidden />Accept</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {sent.length > 0 && (
        <section className="mt-10" aria-labelledby="sent"><h2 id="sent" className="label mb-3">Invitations you sent ({sent.length})</h2>
          <ul className="space-y-2">{sent.map((r) => { const s = studentById(state, r.studentId); return <li key={r.id} className="card flex items-center gap-3 !p-3"><Avatar id={s.id} style={s.avatar} name={s.firstName} className="h-9 w-9 rounded-full" /><span className="text-sm font-semibold">{s.firstName}</span><span className="ml-auto text-xs text-muted">Waiting for their answer</span></li>; })}</ul>
        </section>
      )}
      {reviewed.length > 0 && (
        <section className="mt-10" aria-labelledby="rev">
          <h2 id="rev" className="label mb-3">Reviewed</h2>
          <ul className="space-y-2">
            {reviewed.map((r) => {
              const s = studentById(state, r.studentId);
              return <li key={r.id} className="card flex items-center gap-3 !p-3"><Avatar id={s.id} style={s.avatar} name={s.firstName} className="h-9 w-9 rounded-full" /><span className="text-sm font-semibold">{s.firstName}</span><span className="ml-auto text-xs text-muted">{r.status === "accepted" ? "Accepted" : "Passed"}</span></li>;
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export function Availability() {
  const { pro: me, dispatch, state } = useSession();
  const pro = me!;
  const set = (patch: Record<string, unknown>) => dispatch({ t: "updateMe", patch });
  const used = usedThisMonth(state.matches, pro.id);
  return (
    <div className="max-w-3xl">
      <PageTitle title="Availability" sub="You decide who you meet and when. Changes save immediately." />
      <div className="card space-y-7">
        <section>
          <h2 className="text-lg font-extrabold">Monthly conversation capacity</h2>
          <p className="text-sm text-muted">New matches pause once you reach this number in a calendar month (UTC). You’ve used {used} so far.</p>
          <div className="mt-3 flex items-center gap-3">
            <button className="btn-ghost !h-11 !w-11 !p-0" aria-label="Decrease capacity" onClick={() => set({ monthlyCapacity: Math.max(1, pro.monthlyCapacity - 1) })}>−</button>
            <span className="w-10 text-center text-2xl font-extrabold" aria-live="polite">{pro.monthlyCapacity}</span>
            <button className="btn-ghost !h-11 !w-11 !p-0" aria-label="Increase capacity" onClick={() => set({ monthlyCapacity: Math.min(20, pro.monthlyCapacity + 1) })}>+</button>
            <span className="text-sm text-muted">conversations per month</span>
          </div>
        </section>
        <DayPicker value={pro.availabilityDays} onChange={(v) => v.length && set({ availabilityDays: v })} label="Days you’re open" />
        <TimePicker value={pro.times} onChange={(v) => v.length && set({ times: v })} />
        <section>
          <h2 className="text-lg font-extrabold">Free or paid</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="flex gap-1 rounded-full bg-cloud p-1" role="group" aria-label="Price type">
              <button aria-pressed={pro.price === 0} onClick={() => set({ price: 0 })} className={`rounded-full px-5 py-2 text-sm font-bold ${pro.price === 0 ? "bg-lavender text-white" : ""}`}>Free</button>
              <button aria-pressed={pro.price > 0} onClick={() => set({ price: pro.price || 15 })} className={`rounded-full px-5 py-2 text-sm font-bold ${pro.price > 0 ? "bg-lavender text-white" : ""}`}>Paid</button>
            </div>
            {pro.price > 0 && (
              <label className="flex items-center gap-2 text-sm font-semibold">$<input type="number" min={5} max={200} className="field !w-24" defaultValue={pro.price} onBlur={(e) => set({ price: Math.min(200, Math.max(5, Number(e.target.value) || 5)) })} aria-label="Price in dollars" />per 20-minute chat</label>
            )}
          </div>
          <p className="mt-3 rounded-tile bg-cloud p-3 text-xs text-muted">Paid conversations are an unvalidated business hypothesis. Students are not assumed to be willing to pay, and no payment is processed in this prototype.</p>
        </section>
      </div>
    </div>
  );
}
