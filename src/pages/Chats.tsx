import { useState } from "react";
import { tx } from "../lib/i18n";
import { CheckCircle2, Clock, Copy } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { CoachPanel } from "../components/CoachPanel";
import { Empty, PageTitle, SimBadge } from "../components/Shell";
import { followUpDraft } from "../lib/coach";
import { fmtDate, fmtTime, hasPassed, tzLabel } from "../lib/slots";
import { proById, studentById, useSession } from "../state/store";
import type { Match } from "../types";

function ChatCard({ match }: { match: Match }) {
  const { state, dispatch, setScheduleFor, go } = useSession();
  const student = state.role === "student";
  const pro = proById(state, match.proId);
  const stu = studentById(state, match.studentId);
  const booking = [...state.bookings].reverse().find((b) => b.matchId === match.id && b.status !== "cancelled");
  const [closing, setClosing] = useState(false);
  const [notes, setNotes] = useState("");
  const [reflection, setReflection] = useState("");
  const [copied, setCopied] = useState(false);
  const completed = booking?.status === "completed";
  const name = student ? `${pro.firstName} ${pro.lastName}` : stu.firstName;

  return (
    <li className="card space-y-5">
      <div className="flex items-center gap-4">
        <Avatar id={student ? pro.id : stu.id} style={student ? pro.avatar : stu.avatar} name={name} className="h-16 w-16 shrink-0 rounded-full" />
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold">{name}</h2>
          <p className="truncate text-sm text-muted">{student ? `${pro.title} · ${pro.industry}` : `${stu.fieldOfStudy} · ${stu.university}`}</p>
        </div>
        {completed && <span className="ml-auto flex items-center gap-1 rounded-full bg-sage px-3 py-1 text-[11px] font-extrabold text-sage-dark"><CheckCircle2 size={13} aria-hidden />{tx("Completed")}</span>}
      </div>

      {!booking && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile bg-cloud p-4">
          <p className="text-sm font-semibold">{tx("Not scheduled yet.")}</p>
          <button className="btn-primary" onClick={() => setScheduleFor(match.id)}>{tx("Schedule a coffee chat")}</button>
        </div>
      )}

      {booking?.status === "scheduled" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile bg-cloud p-4">
          <p className="flex items-center gap-2 text-sm font-bold"><Clock size={16} className="text-lavender" aria-hidden />{fmtDate(booking.date)} · {fmtTime(booking.time)} <span className="font-medium text-muted">({tzLabel(booking.tz)}){booking.price > 0 ? ` · $${booking.price}` : ""}</span></p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost !px-4 !py-2" onClick={() => setScheduleFor(match.id)}>{tx("Reschedule")}</button>
            <button className="btn-ghost !px-4 !py-2" onClick={() => { if (confirm("Cancel this coffee chat?")) dispatch({ t: "cancel", bookingId: booking.id }); }}>{tx("Cancel")}</button>
            {hasPassed(booking.date, booking.time, booking.tz) ? <button className="btn-sage !px-4 !py-2" onClick={() => setClosing(true)}>{tx("Mark as completed")}</button> : <span className="self-center text-xs text-muted">{tx("You can mark it completed after it takes place.")}</span>}
          </div>
        </div>
      )}

      {closing && booking && (
        <form className="space-y-3 rounded-tile border border-lavender-soft p-4" onSubmit={(e) => { e.preventDefault(); dispatch({ t: "complete", bookingId: booking.id, notes, reflection }); setClosing(false); }}>
          <p className="font-bold">{tx("How did it go?")}</p>
          <label className="block text-sm font-semibold">{tx("Notes for yourself")}<textarea className="field mt-1" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tx("Advice, names, ideas to follow up on…")} /></label>
          <label className="block text-sm font-semibold">{tx("What did you learn?")}<textarea className="field mt-1" rows={2} value={reflection} onChange={(e) => setReflection(e.target.value)} /></label>
          <div className="flex gap-2"><button type="submit" className="btn-primary !py-2">{tx("Save and complete")}</button><button type="button" className="btn-ghost !py-2" onClick={() => setClosing(false)}>{tx("Not yet")}</button></div>
        </form>
      )}

      {completed && booking && (
        <div className="space-y-4">
          <p className="text-lg font-extrabold text-lavender">{tx("A conversation is just the beginning.")}</p>
          {(booking.notes || booking.reflection) && (
            <div className="grid gap-3 md:grid-cols-2">
              {booking.notes && <div className="rounded-tile bg-cloud p-4"><p className="label">{tx("Your notes")}</p><p className="mt-1 whitespace-pre-wrap text-sm">{booking.notes}</p></div>}
              {booking.reflection && <div className="rounded-tile bg-cloud p-4"><p className="label">{tx("What you learned")}</p><p className="mt-1 whitespace-pre-wrap text-sm">{booking.reflection}</p></div>}
            </div>
          )}
          {student && (
            <div className="rounded-tile border border-lavender-soft p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">{tx("Follow-up message")}</p>
                <button className="btn-ghost !px-4 !py-2" onClick={() => dispatch({ t: "followUp", bookingId: booking.id, draft: followUpDraft(stu, pro, booking.notes, stu.languages[0] === "Spanish" ? "es" : "en") })}>{booking.followUpDraft ? "Draft again" : "Draft a follow-up"}</button>
              </div>
              {booking.followUpDraft ? (
                <>
                  <textarea className="field mt-3 font-mono text-[13px]" rows={8} value={booking.followUpDraft} onChange={(e) => dispatch({ t: "bookingPatch", bookingId: booking.id, patch: { followUpDraft: e.target.value } })} aria-label={tx("Follow-up draft")} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button className="btn-ghost !px-4 !py-2" onClick={async () => { try { await navigator.clipboard.writeText(booking.followUpDraft); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ } }}><Copy size={14} aria-hidden />{copied ? "Copied" : "Copy"}</button>
                    <SimBadge text={tx("Simulated draft")} />
                    <span className="text-xs text-muted">{tx("Careeridian never sends this. You review it and send it yourself.")}</span>
                  </div>
                </>
              ) : <p className="mt-2 text-sm text-muted">{tx("Optional. We’ll write a draft you can edit. Nothing is sent automatically.")}</p>}
              <label className="mt-4 block text-sm font-semibold">Remind me to reconnect on
                <input type="date" className="field mt-1 max-w-[220px]" value={booking.reminderDate} onChange={(e) => dispatch({ t: "bookingPatch", bookingId: booking.id, patch: { reminderDate: e.target.value } })} />
              </label>
              {booking.reminderDate && <p className="mt-1 text-xs text-muted">{tx("Reminder saved in this prototype only. It won’t send a notification.")}</p>}
            </div>
          )}
        </div>
      )}

      {!completed && <CoachPanel match={match} />}
      {!booking && <button className="link text-sm font-semibold text-lavender underline" onClick={() => go("matches")}>{tx("Back to My Connections")}</button>}
    </li>
  );
}

export default function Chats() {
  const { state, go } = useSession();
  const student = state.role === "student";
  const mine = state.matches;
  return (
    <div>
      <PageTitle title={tx("Coffee Chats")} sub={tx("Schedule, prepare, and follow up. Twenty minutes is plenty.")} />
      {mine.length === 0 ? (
        <Empty title={tx("No coffee chats yet")} text={tx("Once you connect with someone, you can schedule a chat and get conversation ideas here.")}>
          <button className="btn-primary" onClick={() => go(student ? "discover" : "requests")}>{student ? tx("Find your people") : tx("Review requests")}</button>
        </Empty>
      ) : <ul className="mx-auto max-w-4xl space-y-5">{mine.map((m) => <ChatCard key={m.id} match={m} />)}</ul>}
    </div>
  );
}
