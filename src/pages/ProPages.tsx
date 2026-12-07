import { Check, ChevronDown } from "lucide-react";
import { tx } from "../lib/i18n";
import { useState } from "react";
import { Avatar } from "../components/Avatar";
import { DayPicker, TimePicker } from "../components/forms";
import { Empty, OriginTag, PageTitle, SimBadge } from "../components/Shell";
import { SIMULATION_LABEL } from "../lib/aiProvider";
import { usedThisMonth } from "../lib/capacity";
import { explainForPro } from "../lib/matching";
import { studentById, useSession } from "../state/store";
import type { ConnectionRequest, Professional } from "../types";

const LONG = 160;
/** Long free-text answers collapse to a few lines with "Show more"; Accept/Pass always sit at the bottom of the card. */
function Clamp({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG;
  return (
    <div>
      <p className="label">{label}</p>
      <p className={`mt-1 text-sm leading-relaxed ${long && !open ? "line-clamp-3" : ""}`}>{text}</p>
      {long && <button className="mt-0.5 text-xs font-bold text-lavender hover:underline" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? tx("Show less") : "Show more"}</button>}
    </div>
  );
}

function RequestCard({ r, pro, full }: { r: ConnectionRequest; pro: Professional; full: boolean }) {
  const { state, dispatch } = useSession();
  const [more, setMore] = useState(false);
  const s = studentById(state, r.studentId);
  const ex = explainForPro(s, pro);
  const unread = state.notifications.some((n) => !n.read && n.kind === "request_received" && n.ref === r.id);
  return (
    <li className="card slide-in flex h-full flex-col gap-4">
      <div className="flex items-center gap-4">
        <Avatar id={s.id} style={s.avatar} name={s.firstName} className="h-16 w-16 shrink-0 rounded-full" />
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold">{s.firstName}{unread && <span className="ml-2 rounded-full bg-lavender px-2 py-0.5 align-middle text-[10px] font-extrabold uppercase text-white">New</span>}</h2>
          <p className="text-sm font-semibold">{s.fieldOfStudy || tx("Student")}</p>
          <p className="truncate text-xs text-muted">{s.university}</p>
        </div>
        <span className="ml-auto flex flex-col items-end gap-1">{r.demoSeed && <span className="rounded-full bg-peach px-2.5 py-0.5 text-[10px] font-extrabold uppercase">{tx("Demo request")}</span>}<OriginTag synthetic={s.synthetic} className="!bg-cloud" /></span>
      </div>
      <div><p className="label">{tx("Interests")}</p><ul className="mt-1.5 flex flex-wrap gap-2">{s.interests.map((i) => <li key={i} className="chip">{i}</li>)}</ul></div>
      {s.wantsToLearn && <Clamp label={tx("Wants to learn about")} text={s.wantsToLearn} />}
      {state.mode === "enhanced" && (
        <div className="rounded-tile bg-lavender-soft/50 p-4">
          <p className="text-sm font-extrabold">{tx("Why you might connect")}</p>
          <p className="mt-1 text-sm leading-relaxed">{ex.text}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2"><SimBadge /><span className="text-[11px] text-muted">{tx(SIMULATION_LABEL)}</span></p>
        </div>
      )}
      {more && (
        <div className="space-y-4">
          {s.background && <Clamp label={tx("Professional background")} text={s.background} />}
          {s.networkingObjectives && <Clamp label={tx("Networking objectives")} text={s.networkingObjectives} />}
          {s.specialties.length > 0 && <div><p className="label">{tx("Specialties")}</p><ul className="mt-1 flex flex-wrap gap-1.5">{s.specialties.map((c) => <li key={c} className="chip-plain">{c}</li>)}</ul></div>}
          <div><p className="label">{tx("Languages")}</p><p className="mt-1 text-sm">{s.languages.join(" · ")}</p></div>
        </div>
      )}
      <button className="inline-flex items-center gap-1 self-start text-xs font-bold text-lavender hover:underline" aria-expanded={more} onClick={() => setMore(!more)}><ChevronDown size={14} className={more ? "rotate-180" : ""} aria-hidden />{more ? tx("Show less") : tx("Full profile")}</button>
      <div className="mt-auto flex gap-3 pt-1">
        <button className="btn-ghost flex-1" onClick={() => dispatch({ t: "respond", requestId: r.id, accept: false })}>{tx("Pass")}</button>
        <button className="btn-primary flex-1" disabled={full} onClick={() => dispatch({ t: "respond", requestId: r.id, accept: true })}><Check size={16} aria-hidden />{tx("Accept")}</button>
      </div>
    </li>
  );
}

export function Requests() {
  const { state, pro: me } = useSession();
  const pro = me!;
  const incoming = state.requests.filter((r) => r.initiatedBy === "student" && r.status === "pending").sort((a, b) => b.createdAt - a.createdAt);
  const sent = state.requests.filter((r) => r.initiatedBy === "professional" && r.status === "pending");
  const reviewed = state.requests.filter((r) => r.status !== "pending");
  const used = usedThisMonth(state.matches, pro.id);
  const full = used >= pro.monthlyCapacity;

  return (
    <div>
      <PageTitle title={incoming.length ? tx("Someone wants to meet you!") : tx("No new requests")} sub={tx("You decide who you meet and when.")} />
      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
        <span className="chip-plain">{tx("{used} of {cap} conversations this month", { used, cap: pro.monthlyCapacity })}</span>
      </div>
      {full && <p className="mb-5 rounded-tile bg-peach/60 p-4 text-sm font-semibold">{tx("You’ve reached your monthly capacity. New connections are paused. Raise it in Availability whenever you’re ready to meet more people.")}</p>}

      {incoming.length === 0 ? (
        <Empty title={tx("You’re all caught up")} text={tx("When a student sends a request, you’ll review it here. Nothing happens unless you say yes.")} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-5 xl:grid-cols-2">
          {incoming.map((r) => <RequestCard key={r.id} r={r} pro={pro} full={full} />)}
        </ul>
      )}

      {sent.length > 0 && (
        <section className="mt-10" aria-labelledby="sent"><h2 id="sent" className="label mb-3">{tx("Invitations you sent")} ({sent.length})</h2>
          <ul className="space-y-2">{sent.map((r) => { const s = studentById(state, r.studentId); return <li key={r.id} className="card flex items-center gap-3 !p-3"><Avatar id={s.id} style={s.avatar} name={s.firstName} className="h-9 w-9 rounded-full" /><span className="text-sm font-semibold">{s.firstName}</span><span className="ml-auto text-xs text-muted">{tx("Waiting for their answer")}</span></li>; })}</ul>
        </section>
      )}
      {reviewed.length > 0 && (
        <section className="mt-10" aria-labelledby="rev">
          <h2 id="rev" className="label mb-3">{tx("Reviewed")}</h2>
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
  const [paid, setPaid] = useState(pro.price > 0);
  const [draft, setDraft] = useState(String(pro.price || 15));
  const draftNum = Math.min(200, Math.max(5, Math.round(Number(draft) || 0)));
  const dirty = paid ? draftNum !== pro.price : pro.price !== 0;
  return (
    <div className="max-w-3xl">
      <PageTitle title={tx("Availability")} sub={tx("You decide who you meet and when. Changes save immediately, except the price, which you confirm below.")} />
      <div className="card space-y-7">
        <section>
          <h2 className="text-lg font-extrabold">{tx("Monthly conversation capacity")}</h2>
          <p className="text-sm text-muted">{tx("New connections pause once you reach this number in a calendar month (UTC). You’ve used {used} so far.", { used })}</p>
          <div className="mt-3 flex items-center gap-3">
            <button className="btn-ghost !h-11 !w-11 !p-0" aria-label={tx("Decrease capacity")} onClick={() => set({ monthlyCapacity: Math.max(1, pro.monthlyCapacity - 1) })}>−</button>
            <span className="w-10 text-center text-2xl font-extrabold" aria-live="polite">{pro.monthlyCapacity}</span>
            <button className="btn-ghost !h-11 !w-11 !p-0" aria-label={tx("Increase capacity")} onClick={() => set({ monthlyCapacity: Math.min(20, pro.monthlyCapacity + 1) })}>+</button>
            <span className="text-sm text-muted">{tx("conversations per month")}</span>
          </div>
        </section>
        <DayPicker value={pro.availabilityDays} onChange={(v) => v.length && set({ availabilityDays: v })} label={tx("Days you’re open")} />
        <TimePicker value={pro.times} onChange={(v) => v.length && set({ times: v })} />
        <section>
          <h2 className="text-lg font-extrabold">{tx("Free or paid")}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="flex gap-1 rounded-full bg-cloud p-1" role="group" aria-label={tx("Price type")}>
              <button aria-pressed={!paid} onClick={() => setPaid(false)} className={`rounded-full px-5 py-2 text-sm font-bold ${!paid ? "bg-lavender text-white" : ""}`}>{tx("Free")}</button>
              <button aria-pressed={paid} onClick={() => setPaid(true)} className={`rounded-full px-5 py-2 text-sm font-bold ${paid ? "bg-lavender text-white" : ""}`}>{tx("Paid")}</button>
            </div>
            {paid && <label className="flex items-center gap-2 text-sm font-semibold">$<input type="number" min={5} max={200} className="field !w-24" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={tx("Price in dollars")} />{tx("per 20-minute chat")}</label>}
            <button className="btn-primary !px-5 !py-2" disabled={!dirty} onClick={() => { void set({ price: paid ? draftNum : 0 }); if (paid) setDraft(String(draftNum)); }}>{tx("Save price")}</button>
          </div>
          <p className="mt-2 text-xs text-muted">{tx("Current price:")} <strong>{pro.price === 0 ? tx("Free") : `$${pro.price}`}</strong>{tx(". The price applies to new bookings only: chats already booked keep the price agreed at the time.")}</p>
          <p className="mt-3 rounded-tile bg-cloud p-3 text-xs text-muted">{tx("Paid conversations are an unvalidated business hypothesis. Students are not assumed to be willing to pay, and no payment is processed in this prototype.")}</p>
        </section>
      </div>
    </div>
  );
}
