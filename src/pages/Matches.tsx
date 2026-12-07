import { Check, Clock, Coffee, FlaskConical } from "lucide-react";
import { tx } from "../lib/i18n";
import { Avatar } from "../components/Avatar";
import { Empty, OriginTag, PageTitle } from "../components/Shell";
import { bookingCta } from "../lib/booking";
import { fmtDate, fmtTime } from "../lib/slots";
import { proById, studentById, useSession } from "../state/store";
import type { ConnectionRequest } from "../types";

/** Requests the OTHER side started: shown to whoever must answer. Accepting creates the connection (mutual consent). */
export function IncomingList({ requests, canAccept }: { requests: ConnectionRequest[]; canAccept: boolean }) {
  const { state, dispatch } = useSession();
  const student = state.role === "student";
  if (requests.length === 0) return null;
  return (
    <ul className="space-y-3">
      {requests.map((r) => {
        const other = student ? proById(state, r.proId) : studentById(state, r.studentId);
        const name = student ? `${proById(state, r.proId).firstName} ${proById(state, r.proId).lastName}` : studentById(state, r.studentId).firstName;
        return (
          <li key={r.id} className="card flex flex-wrap items-center gap-4 !p-4">
            <Avatar id={other.id} style={other.avatar} name={name} className="h-12 w-12 rounded-full" />
            <div className="min-w-0 flex-1"><p className="font-bold">{name}</p><p className="truncate text-xs text-muted">{student ? `${proById(state, r.proId).title} · ${proById(state, r.proId).industry}` : studentById(state, r.studentId).fieldOfStudy}</p><OriginTag synthetic={other.synthetic} className="mt-1 inline-block !bg-cloud" /></div>
            <div className="flex gap-2">
              <button className="btn-ghost !px-4 !py-2" onClick={() => dispatch({ t: "respond", requestId: r.id, accept: false })}>{tx("Pass")}</button>
              <button className="btn-primary !px-4 !py-2" disabled={!canAccept} onClick={() => dispatch({ t: "respond", requestId: r.id, accept: true })}><Check size={15} aria-hidden />{tx("Accept")}</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function Matches() {
  const { state, me, go, setScheduleFor, dispatch, demoMode } = useSession();
  const student = state.role === "student";
  const mine = state.matches;
  const sentByMe = state.requests.filter((r) => r.initiatedBy === state.role);
  const pending = sentByMe.filter((r) => r.status === "pending");
  const passed = sentByMe.filter((r) => r.status === "passed");
  const incoming = state.requests.filter((r) => r.initiatedBy !== state.role && r.status === "pending");

  return (
    <div>
      <PageTitle title={tx("My Connections")} sub={student ? tx("People who said yes to meeting you.") : tx("Students you chose to meet.")} />
      {student && incoming.length > 0 && (
        <section aria-labelledby="w-h" className="mb-10">
          <h2 id="w-h" className="label mb-3">Wants to meet you ({incoming.length})</h2>
          <p className="mb-3 text-sm text-muted">{tx("These professionals reached out first. Accept to connect, or pass. Nothing happens unless you say yes.")}</p>
          <IncomingList requests={incoming} canAccept />
        </section>
      )}
      <section aria-labelledby="m-h" className="mb-10">
        <h2 id="m-h" className="label mb-3">Connections ({mine.length})</h2>
        {mine.length === 0 ? (
          <Empty title={tx("No connections yet")} text={student ? tx("A connection appears here when someone accepts your request, or you accept theirs. Keep exploring while you wait.") : tx("A connection appears here when a student accepts your invitation or you accept their request.")}>
            <button className="btn-primary" onClick={() => go(student ? "discover" : "requests")}>{student ? tx("Keep exploring") : tx("Review requests")}</button>
          </Empty>
        ) : (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            {mine.map((m) => {
              const pro = proById(state, m.proId);
              const stu = studentById(state, m.studentId);
              const other = student ? pro : stu;
              const cta = bookingCta(state.bookings, m.id);
              const booking = cta.state === "scheduled" ? cta.booking : undefined;
              return (
                <li key={m.id} className="card flex min-w-0 flex-col gap-4 !border-sage-dark/20">
                  <div className="flex items-center gap-4">
                    <Avatar id={other.id} style={other.avatar} name={student ? `${pro.firstName} ${pro.lastName}` : stu.firstName} className="h-16 w-16 shrink-0 rounded-full" />
                    <div className="min-w-0">
                      <p className="text-lg font-extrabold">{student ? `${pro.firstName} ${pro.lastName}` : stu.firstName}</p>
                      <p className="truncate text-sm text-muted">{student ? `${pro.title} · ${pro.industry}` : `${stu.fieldOfStudy} · ${stu.university}`}</p>
                    </div>
                    <span className="ml-auto rounded-full bg-sage px-3 py-1 text-[11px] font-extrabold text-sage-dark">{tx("Connected")}</span>
                  </div>
                  {booking ? (
                    <p className="flex items-center gap-2 rounded-tile bg-cloud px-4 py-3 text-sm font-semibold"><Clock size={16} className="text-lavender" aria-hidden />{fmtDate(booking.date)} · {fmtTime(booking.time)}</p>
                  ) : <p className="text-sm text-muted">{cta.state === "completed" ? "Coffee chat completed." : cta.state === "cancelled" ? "The last coffee chat was cancelled." : "No coffee chat scheduled yet."}</p>}
                  <div className="flex gap-3">
                    {cta.action === "schedule"
                      ? <button className="btn-primary flex-1" onClick={() => setScheduleFor(m.id)}><Coffee size={16} aria-hidden />{cta.label}</button>
                      : <button className="btn-primary flex-1" onClick={() => go("chats")}><Coffee size={16} aria-hidden />{cta.label}</button>}
                    {booking && <button className="btn-ghost" onClick={() => setScheduleFor(m.id)}>{tx("Reschedule")}</button>}
                    <button className="btn-ghost" onClick={() => go("chats")}>{tx("Prepare")}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="p-h" className="mb-10">
        <h2 id="p-h" className="label mb-3">{student ? tx("Waiting to hear back") : tx("Invitations you sent")} ({pending.length})</h2>
        {pending.length === 0 ? <p className="text-sm text-muted">{tx("No pending requests.")}</p> : (
          <ul className="space-y-3">
            {pending.map((r) => {
              const other = student ? proById(state, r.proId) : studentById(state, r.studentId);
              const name = student ? `${proById(state, r.proId).firstName} ${proById(state, r.proId).lastName}` : studentById(state, r.studentId).firstName;
              return (
                <li key={r.id} className="card flex items-center gap-4 !p-4">
                  <Avatar id={other.id} style={other.avatar} name={name} className="h-12 w-12 rounded-full" />
                  <div className="min-w-0"><p className="font-bold">{name}</p><p className="truncate text-xs text-muted">{student ? `${proById(state, r.proId).title} · ${proById(state, r.proId).industry}` : studentById(state, r.studentId).fieldOfStudy}</p></div>
                  <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
                    {demoMode && state.demoTools && other.synthetic && (<>
                      <button className="btn-ghost !px-3 !py-1.5 text-xs" title={tx("Demo only: a synthetic profile replies. Flagged as simulated.")} onClick={() => dispatch({ t: "simulate", requestId: r.id, accept: true })}><FlaskConical size={13} aria-hidden />{tx("Simulate accept")}</button>
                      <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => dispatch({ t: "simulate", requestId: r.id, accept: false })}>{tx("Simulate decline")}</button>
                    </>)}
                    <span className="rounded-full bg-peach px-3 py-1 text-[11px] font-extrabold">{tx("Waiting to hear back")}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {passed.length > 0 && (
        <section aria-labelledby="x-h">
          <h2 id="x-h" className="label mb-3">Not available right now ({passed.length})</h2>
          <p className="mb-3 text-sm text-muted">{tx("Some people aren’t able to meet at the moment. It isn’t a reflection on you, and there are plenty more people to meet.")}</p>
          <ul className="space-y-3">
            {passed.map((r) => {
              const other = student ? proById(state, r.proId) : studentById(state, r.studentId);
              return <li key={r.id} className="card flex items-center gap-4 !p-4 opacity-80"><Avatar id={other.id} style={other.avatar} name={other.firstName} className="h-10 w-10 rounded-full" /><p className="text-sm font-semibold">{other.firstName}</p></li>;
            })}
          </ul>
        </section>
      )}
      <p className="sr-only">Signed in as {me.firstName}</p>
    </div>
  );
}
