import { useEffect, useRef, useState, type ReactNode } from "react";
import { tx } from "../lib/i18n";
import { CalendarCheck, Clock, Globe2, X } from "lucide-react";
import { bookingCta } from "../lib/booking";
import { fmtDate, fmtTime, localEquivalent, slotsFor, tzLabel, SLOT_TZ } from "../lib/slots";
import { proById, studentById, useSession } from "../state/store";
import { Avatar } from "./Avatar";
import { defaultPage } from "./Shell";

function Overlay({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !box.current) return;
      const f = Array.from(box.current.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input, select, textarea"));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-midnight/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} className="relative w-full max-w-lg">{children}</div>
    </div>
  );
}

const CONFETTI = ["#6850C9", "#D5E9D9", "#FFDBBA", "#E7DCF8", "#29223E"];

export function MatchModal() {
  const { state, dispatch, celebrate, setCelebrate, setScheduleFor, go } = useSession();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, [celebrate?.matchId]);
  if (!celebrate) return null;
  const m = state.matches.find((x) => x.id === celebrate.matchId);
  if (!m) return null;
  const pro = proById(state, m.proId);
  const stu = studentById(state, m.studentId);
  const side = state.role;
  const close = () => { void dispatch({ t: "celebrated", matchId: m.id }); setCelebrate(null); };
  const other = side === "student" ? pro.firstName : stu.firstName;
  const cta = bookingCta(state.bookings, m.id);
  const onCta = () => { close(); if (cta.action === "schedule") setScheduleFor(m.id); else go("chats"); };
  return (
    <Overlay onClose={close} label={tx("You're connected")}>
      <div className="pop relative overflow-hidden rounded-card bg-white p-8 text-center shadow-soft">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {Array.from({ length: 16 }).map((_, i) => (
            <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${(i % 6) * 0.08}s`, animationDuration: `${1.3 + (i % 4) * 0.2}s` }} />
          ))}
        </div>
        <div className="relative flex items-center justify-center">
          <Avatar id={stu.id} style={stu.avatar} name={stu.firstName} className="h-32 w-32 rounded-full border-4 border-white shadow-soft" />
          <Avatar id={pro.id} style={pro.avatar} name={`${pro.firstName} ${pro.lastName}`} className="-ml-10 h-32 w-32 rounded-full border-4 border-white shadow-soft" />
        </div>
        <h2 className="relative mt-6 text-4xl font-extrabold tracking-tight text-lavender">{tx("You’re connected!")}</h2>
        <p className="relative mt-2 text-lg">{tx("You both want to connect.")}</p>
        <p className="relative mt-1 text-sm text-muted">You and {other} can now plan a 20-minute coffee chat.</p>
        <div className="relative mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button ref={btn} className="btn-primary" onClick={onCta}>{cta.label}</button>
          <button className="btn-ghost" onClick={() => { close(); go(defaultPage(state.role)); }}>{tx("Keep exploring")}</button>
        </div>
      </div>
    </Overlay>
  );
}

export function Scheduler() {
  const { state, dispatch, scheduleFor, setScheduleFor, go } = useSession();
  const [pick, setPick] = useState<{ date: string; time: string } | null>(null);
  const [done, setDone] = useState<null | { date: string; time: string; tz: string; reschedule: boolean }>(null);
  useEffect(() => { setPick(null); setDone(null); }, [scheduleFor]);
  if (!scheduleFor) return null;
  const m = state.matches.find((x) => x.id === scheduleFor);
  if (!m) return null;
  const pro = proById(state, m.proId);
  const stu = studentById(state, m.studentId);
  // Always show the OTHER participant: the student sees the professional, the professional sees the student.
  const viewerIsPro = state.role === "professional";
  const other = viewerIsPro ? { id: stu.id, avatar: stu.avatar, first: stu.firstName, full: stu.firstName } : { id: pro.id, avatar: pro.avatar, first: pro.firstName, full: `${pro.firstName} ${pro.lastName}` };
  const existing = state.bookings.find((b) => b.matchId === m.id && b.status === "scheduled");
  // Price: an existing booking keeps the price agreed when it was made; a new one uses the professional's current price.
  const price = existing ? existing.price : pro.price;
  const priceText = price === 0 ? tx("Free") : `$${price}`;
  const takenSlots = state.proSlots.filter((t) => !(existing && t.proId === existing.proId && t.date === existing.date && t.time === existing.time));
  const days = slotsFor(pro, takenSlots);
  const zone = tzLabel(state.slotTz || SLOT_TZ);
  const close = () => setScheduleFor(null);
  const confirm = async () => {
    if (!pick) return;
    // The server validates availability, capacity of the slot and duplicates; only show success when it accepts.
    const r = existing ? await dispatch({ t: "reschedule", bookingId: existing.id, ...pick }) : await dispatch({ t: "book", matchId: m.id, ...pick, expectedPrice: price });
    if (r.ok) setDone({ ...pick, tz: zone, reschedule: !!existing }); else setPick(null);
  };
  return (
    <Overlay onClose={close} label={tx("Schedule a coffee chat")}>
      <div className="pop rounded-card bg-white p-7 shadow-soft">
        <button onClick={close} aria-label={tx("Close")} className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-cloud"><X size={18} /></button>
        {done ? (
          <div className="text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sage text-sage-dark"><CalendarCheck size={30} aria-hidden /></div>
            <h2 className="mt-4 text-2xl font-extrabold">{done.reschedule ? "Chat rescheduled" : "You’re booked!"}</h2>
            <p className="mt-2 text-lg font-semibold">{fmtDate(done.date)} · {fmtTime(done.time)}</p>
            <p className="text-sm text-muted">20-minute coffee chat with {other.full} · {done.tz}</p>
            <p className="mt-4 rounded-tile bg-cloud p-3 text-xs text-muted">{tx("This confirmation lives inside Careeridian. No calendar event or video link has been created in this prototype, so agree on where to meet.")}</p>
            <div className="mt-6 flex justify-center gap-3">
              <button className="btn-primary" onClick={() => { close(); go("chats"); }}>{tx("See my coffee chats")}</button>
              <button className="btn-ghost" onClick={close}>{tx("Done")}</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <Avatar id={other.id} style={other.avatar} name={other.first} className="h-16 w-16 rounded-full" />
              <div>
                <h2 className="text-2xl font-extrabold">{existing ? "Reschedule" : "Schedule"} your coffee chat</h2>
                <p className="text-sm text-muted">with {other.full}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="chip"><Clock size={13} aria-hidden />{tx("20 minutes")}</span>
              <span className="chip"><Globe2 size={13} aria-hidden />{zone}</span>
              <span className={`chip ${price === 0 ? "!bg-sage !text-sage-dark" : "!bg-peach !text-midnight"}`}>{priceText}</span>
            </div>
            {price > 0 && <p className="mt-2 text-xs text-muted">{existing ? "Rescheduling keeps the price you agreed. " : ""}Price shown for transparency. No payment is processed in this prototype.</p>}
            <div className="mt-5 max-h-[320px] space-y-4 overflow-y-auto pr-1">
              {days.length === 0 && <p className="text-sm text-muted">{tx("No open times right now.")}</p>}
              {days.map((d) => (
                <div key={d.date}>
                  <p className="label">{d.label}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {d.times.map((t) => {
                      const sel = pick?.date === d.date && pick.time === t.time;
                      return (
                        <button key={t.time} disabled={t.taken} aria-pressed={sel} onClick={() => setPick({ date: d.date, time: t.time })}
                          className={`rounded-full border px-4 py-2 text-sm font-bold transition ${t.taken ? "cursor-not-allowed border-lavender-soft bg-cloud text-muted line-through" : sel ? "border-lavender bg-lavender text-white" : "border-lavender-soft bg-white hover:border-lavender"}`}>
                          {fmtTime(t.time)}{t.taken ? " (taken)" : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {pick && <p className="mt-3 text-xs font-semibold">{fmtDate(pick.date)} · {fmtTime(pick.time)} {zone}{localEquivalent(pick.date, pick.time, state.slotTz || SLOT_TZ) ? <span className="block font-normal text-muted">{localEquivalent(pick.date, pick.time, state.slotTz || SLOT_TZ)}</span> : null}</p>}
            <p className="mt-2 text-[11px] text-muted">Times come from the professional’s weekly availability, shown in {zone}. Booked slots are taken for everyone.</p>
            <button className="btn-primary mt-4 w-full" disabled={!pick} onClick={confirm}>{existing ? "Confirm new time" : "Confirm booking"}</button>
          </>
        )}
      </div>
    </Overlay>
  );
}

