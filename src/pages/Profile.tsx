import { Bookmark } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { priceLabel } from "../components/ProfileCard";
import { Empty, PageTitle } from "../components/Shell";
import { LanguagePrefs } from "../components/LanguagePrefs";
import { ME_ID, proById, useStore } from "../state/store";

export function Saved() {
  const { state, dispatch, go } = useStore();
  const saved = state.pros.filter((p) => state.saved.includes(p.id));
  const requested = (id: string) => state.requests.some((r) => r.studentId === ME_ID && r.proId === id);
  return (
    <div>
      <PageTitle title="Saved Profiles" sub="People you want to come back to." />
      {saved.length === 0 ? (
        <Empty title="Nothing saved yet" text="Tap the bookmark on a profile to keep it here for later.">
          <button className="btn-primary" onClick={() => go("discover")}>Go to Discover</button>
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {saved.map((p) => (
            <li key={p.id} className="card flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <Avatar style={p.avatar} photo={p.photo} name={p.firstName} className="h-16 w-16 rounded-full" />
                <div className="min-w-0"><p className="text-lg font-extrabold">{p.firstName} {p.lastName}</p><p className="truncate text-sm text-muted">{p.title} · {p.industry}</p></div>
                <span className="ml-auto text-xs font-bold text-muted">{priceLabel(p)}</span>
              </div>
              <ul className="flex flex-wrap gap-2">{p.canHelp.map((c) => <li key={c} className="chip">{c}</li>)}</ul>
              <div className="flex gap-3">
                <button className="btn-primary flex-1" disabled={requested(p.id)} onClick={() => dispatch({ t: "connect", proId: p.id })}>{requested(p.id) ? "Request sent" : "Let’s connect"}</button>
                <button className="btn-ghost" onClick={() => dispatch({ t: "save", proId: p.id })} aria-label={`Remove ${p.firstName} from saved`}><Bookmark size={16} fill="currentColor" aria-hidden /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Profile() {
  const { state, me, dispatch } = useStore();
  if (state.role === "professional") {
    const p = proById(state, state.actingProId);
    return (
      <div className="max-w-3xl">
        <PageTitle title="My Profile" sub="This is how students see you." />
        <div className="card space-y-4">
          <div className="flex items-center gap-4"><Avatar style={p.avatar} photo={p.photo} name={p.firstName} className="h-20 w-20 rounded-full" /><div><p className="text-2xl font-extrabold">{p.firstName} {p.lastName}</p><p className="text-sm text-muted">{p.title} · {p.industry} · {p.years} years</p></div></div>
          <p className="text-[15px]">“{p.bio}”</p>
          <div><p className="label">I can help with</p><ul className="mt-2 flex flex-wrap gap-2">{p.canHelp.map((c) => <li key={c} className="chip">{c}</li>)}</ul></div>
          <div><p className="label">Languages</p><p className="mt-1 text-sm">{p.languages.join(" · ")}</p></div>
          <p className="text-xs text-muted">Demo profile (synthetic). Availability and pricing can be changed under Availability.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="max-w-3xl">
      <PageTitle title="My Profile" sub="Changes here shape your recommendations." />
      <div className="card space-y-5">
        <div className="flex items-center gap-4"><Avatar style={me.avatar} name={me.firstName} className="h-20 w-20 rounded-full" /><div><p className="text-2xl font-extrabold">{me.firstName}</p><p className="text-sm text-muted">{me.fieldOfStudy} · {me.university}</p><p className="text-sm text-muted">{me.background}</p></div></div>
        <label className="block text-sm font-semibold">What I want to learn
          <textarea className="field mt-1" rows={3} value={me.wantsToLearn} onChange={(e) => dispatch({ t: "updateMe", patch: { wantsToLearn: e.target.value } })} />
        </label>
        <LanguagePrefs value={me} onChange={(patch) => dispatch({ t: "updateMe", patch })} />
      </div>
    </div>
  );
}
