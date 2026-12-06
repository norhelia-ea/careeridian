import { Clock, Coffee } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { Empty, PageTitle } from "../components/Shell";
import { fmtDate, fmtTime } from "../lib/slots";
import { ME_ID, proById, studentById, useStore } from "../state/store";

export default function Matches() {
  const { state, go, setScheduleFor } = useStore();
  const student = state.role === "student";
  const mine = state.matches.filter((m) => (student ? m.studentId === ME_ID : m.proId === state.actingProId));
  const pending = student ? state.requests.filter((r) => r.studentId === ME_ID && r.status === "pending") : [];
  const passed = student ? state.requests.filter((r) => r.studentId === ME_ID && r.status === "passed") : [];

  return (
    <div>
      <PageTitle title="My Matches" sub={student ? "People who said yes to meeting you." : "Students you chose to meet."} />
      <section aria-labelledby="m-h" className="mb-10">
        <h2 id="m-h" className="label mb-3">Matches ({mine.length})</h2>
        {mine.length === 0 ? (
          <Empty title="No matches yet" text={student ? "A match appears here when someone accepts your request. Keep exploring while you wait." : "Accept a request and your match will show up here."}>
            <button className="btn-primary" onClick={() => go(student ? "discover" : "requests")}>{student ? "Keep exploring" : "Review requests"}</button>
          </Empty>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {mine.map((m) => {
              const pro = proById(state, m.proId);
              const stu = studentById(state, m.studentId);
              const other = student ? pro : null;
              const booking = state.bookings.find((b) => b.matchId === m.id && b.status === "scheduled");
              return (
                <li key={m.id} className="card flex flex-col gap-4 !border-sage-dark/20">
                  <div className="flex items-center gap-4">
                    <Avatar style={(other ?? stu).avatar} photo={other?.photo} name={(other ?? stu).firstName} className="h-16 w-16 shrink-0 rounded-full" />
                    <div className="min-w-0">
                      <p className="text-lg font-extrabold">{student ? `${pro.firstName} ${pro.lastName}` : stu.firstName}</p>
                      <p className="truncate text-sm text-muted">{student ? `${pro.title} · ${pro.industry}` : `${stu.fieldOfStudy} · ${stu.university}`}</p>
                    </div>
                    <span className="ml-auto rounded-full bg-sage px-3 py-1 text-[11px] font-extrabold text-sage-dark">Matched</span>
                  </div>
                  {booking ? (
                    <p className="flex items-center gap-2 rounded-tile bg-cloud px-4 py-3 text-sm font-semibold"><Clock size={16} className="text-lavender" aria-hidden />{fmtDate(booking.date)} · {fmtTime(booking.time)}</p>
                  ) : (
                    <p className="text-sm text-muted">No coffee chat scheduled yet.</p>
                  )}
                  <div className="flex gap-3">
                    <button className="btn-primary flex-1" onClick={() => setScheduleFor(m.id)}><Coffee size={16} aria-hidden />{booking ? "Reschedule" : "Schedule a coffee chat"}</button>
                    <button className="btn-ghost" onClick={() => go("chats")}>Prepare</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {student && (
        <>
          <section aria-labelledby="p-h" className="mb-10">
            <h2 id="p-h" className="label mb-3">Waiting to hear back ({pending.length})</h2>
            {pending.length === 0 ? <p className="text-sm text-muted">No pending requests.</p> : (
              <ul className="space-y-3">
                {pending.map((r) => {
                  const pro = proById(state, r.proId);
                  return (
                    <li key={r.id} className="card flex items-center gap-4 !p-4">
                      <Avatar style={pro.avatar} photo={pro.photo} name={pro.firstName} className="h-12 w-12 rounded-full" />
                      <div className="min-w-0"><p className="font-bold">{pro.firstName} {pro.lastName}</p><p className="truncate text-xs text-muted">{pro.title} · {pro.industry}</p></div>
                      <span className="ml-auto rounded-full bg-peach px-3 py-1 text-[11px] font-extrabold">Request pending</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {passed.length > 0 && (
            <section aria-labelledby="x-h">
              <h2 id="x-h" className="label mb-3">Not available right now ({passed.length})</h2>
              <p className="mb-3 text-sm text-muted">Some people aren’t able to meet at the moment. It isn’t a reflection on you, and there are plenty more people to meet.</p>
              <ul className="space-y-3">
                {passed.map((r) => {
                  const pro = proById(state, r.proId);
                  return <li key={r.id} className="card flex items-center gap-4 !p-4 opacity-80"><Avatar style={pro.avatar} photo={pro.photo} name={pro.firstName} className="h-10 w-10 rounded-full" /><p className="text-sm font-semibold">{pro.firstName} {pro.lastName}</p></li>;
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
