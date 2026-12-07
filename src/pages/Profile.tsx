import { Bookmark, Save } from "lucide-react";
import { tx } from "../lib/i18n";
import { useEffect, useState } from "react";
import { Avatar } from "../components/Avatar";
import { Card, Field, SpecialtiesInput, StudentAvailability, TagInput, toggle } from "../components/forms";
import { TopicPicker } from "../components/TopicPicker";
import { suggestForProfessional, suggestForStudent } from "../lib/suggestions";
import { PhotoManager } from "../components/PhotoManager";
import { LanguagePrefs } from "../components/LanguagePrefs";
import { priceLabel } from "../components/ProfileCard";
import { Empty, OriginTag, PageTitle } from "../components/Shell";
import { BACKGROUND_FIELDS, GOALS, INTERESTS } from "../data/vocab";
import { useSession } from "../state/store";
import { FIELD_ICON, GOAL_META } from "../components/meta";
import type { Professional, Student } from "../types";

export function Saved() {
  const { state, dispatch, go } = useSession();
  const student = state.role === "student";
  const saved = state.saved.map((id) => (student ? state.pros.find((p) => p.id === id) : state.students.find((s) => s.id === id))).filter(Boolean) as (Professional | Student)[];
  const requestedWith = (id: string) => state.requests.some((r) => r.studentId === id || r.proId === id) || state.matches.some((m) => m.studentId === id || m.proId === id);
  return (
    <div>
      <PageTitle title={tx("Saved Profiles")} sub={tx("People you want to come back to.")} />
      {saved.length === 0 ? (
        <Empty title={tx("Nothing saved yet")} text={tx("Tap the bookmark on a profile to keep it here for later.")}>
          <button className="btn-primary" onClick={() => go("discover")}>{tx("Go to Discover")}</button>
        </Empty>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          {saved.map((p) => {
            const isPro = p.role === "professional";
            return (
              <li key={p.id} className="card flex flex-col gap-4">
                <div className="flex items-center gap-4">
                  <Avatar id={p.id} style={p.avatar} name={isPro ? `${p.firstName} ${p.lastName}` : p.firstName} className="h-16 w-16 rounded-full" />
                  <div className="min-w-0"><p className="text-lg font-extrabold">{isPro ? `${p.firstName} ${p.lastName}` : p.firstName}</p><p className="truncate text-sm text-muted">{isPro ? `${p.title} · ${p.industry}` : p.fieldOfStudy}</p></div>
                  {isPro && <span className="ml-auto text-xs font-bold text-muted">{priceLabel(p)}</span>}
                </div>
                <ul className="flex flex-wrap gap-2">{(isPro ? p.canHelp : p.interests).map((c) => <li key={c} className="chip">{c}</li>)}</ul>
                <div className="flex gap-3">
                  <button className="btn-primary flex-1" disabled={requestedWith(p.id)} onClick={() => dispatch({ t: "connect", targetId: p.id })}>{requestedWith(p.id) ? "Already in touch" : isPro ? "Let’s connect" : "Offer to meet"}</button>
                  <button className="btn-ghost" onClick={() => dispatch({ t: "save", targetId: p.id })} aria-label={`Remove ${p.firstName} from saved`}><Bookmark size={16} fill="currentColor" aria-hidden /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Editable profile with an explicit Save: nothing is written until the user presses it, and only their own record can change. */
export function Profile() {
  const { state, me, dispatch, demoMode } = useSession();
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setDraft({}); setSaved(false); }, [me.id]);
  const v = { ...(me as unknown as Record<string, unknown>), ...draft };
  const set = (p: Record<string, unknown>) => { setSaved(false); setDraft((d) => ({ ...d, ...p })); };
  const dirtyKeys = Object.keys(draft).filter((k) => !sameJson(draft[k], (me as unknown as Record<string, unknown>)[k]));
  const save = async () => {
    setSaving(true);
    const patch = Object.fromEntries(dirtyKeys.map((k) => [k, draft[k]]));
    const r = await dispatch({ t: "updateMe", patch });
    setSaving(false);
    if (r.ok) { setDraft({}); setSaved(true); }
  };
  const isStudent = state.role === "student";
  const mine = state.identities.find((i) => i.id === me.id);
  const str = (k: string) => (v[k] as string) ?? "";
  const arr = <T,>(k: string) => (v[k] as T[]) ?? [];
  const sugg = isStudent
    ? suggestForStudent({ fieldOfStudy: str("fieldOfStudy"), level: str("level"), backgroundField: str("backgroundField"), interests: arr<string>("interests"), goals: arr<string>("goals"), specialties: arr<string>("specialties"), background: str("background") })
    : suggestForProfessional({ title: str("title"), industry: str("industry"), field: str("field"), years: (v.years as number) ?? 0, specialties: arr<string>("specialties"), background: str("background"), expertise: arr<string>("expertise"), transitionFrom: arr<string>("transitionFrom") });
  const text = (k: string, label: string, props: { rows?: number; max?: number; hint?: string } = {}) => (
    <Field label={label} hint={props.hint}>{props.rows ? <textarea className="field" rows={props.rows} maxLength={props.max} value={str(k)} onChange={(e) => set({ [k]: e.target.value })} /> : <input className="field" maxLength={props.max} value={str(k)} onChange={(e) => set({ [k]: e.target.value })} />}</Field>
  );

  return (
    <div className="max-w-6xl pb-32 lg:pb-24">
      <PageTitle title={tx("My Profile")} sub={isStudent ? tx("Changes here shape your recommendations. Press Save to apply them.") : tx("This is how students see you. Press Save to apply changes.")} />
      <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="card space-y-4 lg:sticky lg:top-24">
        <Avatar id={me.id} style={me.avatar} name={me.firstName} className="mx-auto block aspect-[4/5] w-full max-w-[260px] rounded-card" />
        <div className="text-center">
          <p className="text-2xl font-extrabold">{me.firstName}{!isStudent && ` ${(me as Professional).lastName}`}</p>
          <p className="text-sm text-muted">{isStudent ? `${(me as Student).fieldOfStudy} · ${(me as Student).university}` : `${(me as Professional).title} · ${(me as Professional).industry}`}</p>
          <div className="mt-2"><OriginTag synthetic={!!mine?.synthetic} className="!bg-cloud" /></div>
        </div>
        {mine?.synthetic
          ? (demoMode ? <p className="rounded-tile bg-cloud p-3 text-xs text-muted">{tx("Synthetic demo profile (id")} <code className="break-all">{me.id}</code>).</p> : <p className="rounded-tile bg-cloud p-3 text-xs text-muted">{tx("This is a fictional, synthetic profile.")}</p>)
          : <PhotoManager />}
      </aside>
      <div className="card min-w-0 space-y-6">

        {isStudent ? (<>
          <div className="grid gap-4 sm:grid-cols-2">{text("firstName", tx("First name"), { max: 60 })}{text("lastName", tx("Last name"), { max: 60, hint: tx("Only you can see it") })}</div>
          <div className="grid gap-4 sm:grid-cols-2">{text("university", "University", { max: 120, rows: 2 })}{text("fieldOfStudy", "Field of study", { max: 120, rows: 2 })}</div>
          {text("background", tx("Previous professional experience"), { rows: 3, max: 300, hint: tx("Optional. Your work history, not your current studies.") })}
          <div><p className="text-sm font-semibold">{tx("Background field")}</p><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{BACKGROUND_FIELDS.map((b) => <Card key={b} on={str("backgroundField") === b} onClick={() => set({ backgroundField: str("backgroundField") === b ? "" : b })} icon={FIELD_ICON[b]} title={tx(b)} />)}</div></div>
          <div><p className="text-sm font-semibold">{tx("Career goals")}</p><div className="mt-2 grid gap-3 sm:grid-cols-2">{GOALS.map((g) => <Card key={g} on={arr<string>("goals").includes(g)} onClick={() => set({ goals: toggle(arr<string>("goals"), g) })} icon={GOAL_META[g].icon} title={tx(g)} />)}</div></div>
          <div><p className="text-sm font-semibold">{tx("Industry interests")}</p><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{INTERESTS.map((g) => <Card key={g} on={arr<string>("interests").includes(g)} onClick={() => set({ interests: toggle(arr<string>("interests"), g) })} icon={FIELD_ICON[g]} title={tx(g)} />)}</div></div>
          <TopicPicker label={tx("Topics I want to learn about")} value={arr<string>("learnTopics")} onChange={(x) => set({ learnTopics: x })} suggestions={sugg} idPrefix="edit-learn" />
          {text("wantsToLearn", tx("What I want to learn"), { rows: 3, max: 300 })}
          <TagInput label={tx("Types of people I’d like to meet")} value={arr<string>("peopleToMeet")} onChange={(x) => set({ peopleToMeet: x })} placeholder={tx("Type a kind of person and press Enter")} />
          {text("networkingObjectives", "Networking objectives", { rows: 3, max: 500, hint: "Optional" })}
          <SpecialtiesInput value={arr<string>("specialties")} onChange={(x) => set({ specialties: x })} />
          <LanguagePrefs value={v as never} onChange={(p) => set(p)} />
          <StudentAvailability days={arr<number>("availabilityDays")} windows={arr<string>("timeWindows")} format={str("meetingFormat")} onChange={(p) => set(p)} />
        </>) : (<>
          <div className="grid gap-4 sm:grid-cols-2">{text("firstName", tx("First name"), { max: 60 })}{text("lastName", tx("Last name"), { max: 60 })}</div>
          <div className="grid gap-4 sm:grid-cols-2">{text("title", "Current role", { max: 120 })}{text("industry", "Industry", { max: 120 })}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx("Functional area")}><select className="field" value={str("field")} onChange={(e) => set({ field: e.target.value })}>{INTERESTS.map((i) => <option key={i} value={i}>{tx(i)}</option>)}</select></Field>
            <Field label={tx("Years of experience")}><input type="number" min={0} max={60} className="field" value={(v.years as number) ?? 0} onChange={(e) => set({ years: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })} /></Field>
          </div>
          {text("background", tx("Professional background"), { rows: 3, max: 400 })}
          {text("bio", "Short bio", { rows: 2, max: 300 })}
          <TagInput label={tx("Areas of expertise")} value={arr<string>("expertise")} onChange={(x) => set({ expertise: x })} />
          <TopicPicker label={tx("Topics I can help with")} value={arr<string>("canHelp")} onChange={(x) => { if (x.length) set({ canHelp: x }); }} suggestions={sugg} idPrefix="edit-help" />
          <div><p className="text-sm font-semibold">{tx("Fields I’d like to connect with students in")}</p><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{INTERESTS.map((g) => <Card key={g} on={arr<string>("interests").includes(g)} onClick={() => set({ interests: toggle(arr<string>("interests"), g) })} icon={FIELD_ICON[g]} title={tx(g)} />)}</div></div>
          <div><p className="text-sm font-semibold">{tx("I moved into my field from")}</p><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{BACKGROUND_FIELDS.map((b) => <Card key={b} on={arr<string>("transitionFrom").includes(b)} onClick={() => set({ transitionFrom: toggle(arr<string>("transitionFrom"), b) })} icon={FIELD_ICON[b]} title={tx(b)} />)}</div></div>
          {text("interestedIn", "Who I’d enjoy meeting", { rows: 2, max: 300 })}
          {text("networkingObjectives", "My networking objectives", { rows: 2, max: 500 })}
          <SpecialtiesInput value={arr<string>("specialties")} onChange={(x) => set({ specialties: x })} />
          <LanguagePrefs value={v as never} onChange={(p) => set(p)} variant="professional" />
          <p className="text-xs text-muted">{tx("Open days, time slots, monthly capacity and price are under Availability.")}</p>
        </>)}

        <div className="sticky bottom-24 z-10 flex items-center gap-3 rounded-tile border border-line bg-white/95 p-3 shadow-soft backdrop-blur lg:bottom-4">
          <button className="btn-primary" disabled={dirtyKeys.length === 0 || saving} onClick={save}><Save size={16} aria-hidden />{saving ? tx("Saving…") : tx("Save changes")}</button>
          {dirtyKeys.length > 0 && <button className="btn-ghost" onClick={() => setDraft({})}>{tx("Discard")}</button>}
          <span className="text-xs text-muted" aria-live="polite">{saved ? tx("Saved.") : dirtyKeys.length ? tx(dirtyKeys.length === 1 ? "{n} unsaved change" : "{n} unsaved changes", { n: dirtyKeys.length }) : tx("No changes")}</span>
        </div>
      </div>
      </div>
    </div>
  );
}
