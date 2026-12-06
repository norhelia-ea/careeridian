// Dedicated professional registration + onboarding. Creates a NEW professional record only at the final step.
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Minus, Plus } from "lucide-react";
import { Card, DayPicker, Field, OnboardShell, SpecialtiesInput, TagInput, TimePicker, toggle } from "../components/forms";
import { LanguagePrefs } from "../components/LanguagePrefs";
import { BACKGROUND_FIELDS, INTERESTS } from "../data/vocab";
import { useStore } from "../state/store";
import type { ProInput } from "../api";
import { FIELD_ICON } from "./Onboarding";

const EMPTY: ProInput = {
  firstName: "", lastName: "", title: "", industry: "", field: "", years: 0, background: "", bio: "", expertise: [], canHelp: [], interestedIn: "", interests: [],
  transitionFrom: [], networkingObjectives: "", specialties: [], languages: ["English"], preferredLanguage: "", preferSameLanguage: false, availabilityDays: [], times: [], monthlyCapacity: 3, price: 0,
};
const TITLES = ["Tell us about your work.", "Your story and expertise.", "Who would you like to meet?", "Languages you can talk in.", "Your time, your terms."];
const SUBS = ["Students will see this on your profile.", "What shaped your path, and what you know well.", "Pick what you can help with and who you’d enjoy talking to.", "Choose how you’d like conversations to go.", "You decide when you’re open and how many conversations you take."];

export default function ProOnboarding() {
  const { registerPro, go } = useStore();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<ProInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<ProInput>) => setF((x) => ({ ...x, ...p }));
  const last = TITLES.length;

  const missing: string[] = [];
  if (step === 0) {
    if (!f.firstName.trim()) missing.push("first name"); if (!f.title.trim()) missing.push("current role"); if (!f.industry.trim()) missing.push("industry"); if (!f.field) missing.push("functional area");
  }
  if (step === 2 && f.canHelp.length === 0) missing.push("at least one topic you can help with");
  if (step === 3 && f.languages.length === 0) missing.push("at least one language");
  if (step === 4) { if (f.availabilityDays.length === 0) missing.push("at least one open day"); if (f.times.length === 0) missing.push("at least one time slot"); }

  const finish = async () => {
    setBusy(true); setErr(null);
    const r = await registerPro({ ...f, firstName: f.firstName.trim(), title: f.title.trim(), industry: f.industry.trim() });
    setBusy(false);
    if (!r.ok) setErr(r.error ?? "Could not create your profile"); else go("discover");
  };

  return (
    <OnboardShell step={Math.min(step, last - 1)} total={last} kicker="Share your experience with students who are ready to listen."
      title={step < last ? TITLES[step] : "You’re almost live."} sub={step < last ? SUBS[step] : "Students can discover you; nothing happens unless you say yes."}
      footer={step < last ? (
        <div>
          {missing.length > 0 && <p className="mb-3 text-xs text-muted" aria-live="polite">Still needed: {missing.join(", ")}.</p>}
          <div className="flex items-center justify-between">
            <button className="btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={16} aria-hidden />Back</button>
            <button className="btn-primary !px-8" disabled={missing.length > 0} onClick={() => setStep(step + 1)}>{step === last - 1 ? "Review" : "Continue"} <ArrowRight size={16} aria-hidden /></button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <button className="btn-ghost" onClick={() => setStep(last - 1)}><ArrowLeft size={16} aria-hidden />Back</button>
          <button className="btn-primary !px-8" disabled={busy} onClick={finish}>{busy ? "Creating…" : "Create my profile"} <ArrowRight size={16} aria-hidden /></button>
        </div>
      )}>
      {step === 0 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name"><input className="field" value={f.firstName} onChange={(e) => set({ firstName: e.target.value })} maxLength={60} autoComplete="given-name" /></Field>
            <Field label="Last name" hint="Optional"><input className="field" value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} maxLength={60} autoComplete="family-name" /></Field>
          </div>
          <Field label="Current role"><input className="field" value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} placeholder="e.g. Senior Data Analyst" /></Field>
          <Field label="Industry"><input className="field" value={f.industry} onChange={(e) => set({ industry: e.target.value })} maxLength={120} placeholder="e.g. Healthcare, FinTech, Retail" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Functional area"><select className="field" value={f.field} onChange={(e) => set({ field: e.target.value })}><option value="">Choose…</option>{INTERESTS.map((i) => <option key={i}>{i}</option>)}</select></Field>
            <Field label="Years of experience"><input type="number" min={0} max={60} className="field" value={f.years} onChange={(e) => set({ years: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })} /></Field>
          </div>
        </div>
      )}
      {step === 1 && (
        <div className="space-y-5">
          <Field label="Professional background" hint="Optional"><textarea className="field" rows={3} maxLength={400} value={f.background} onChange={(e) => set({ background: e.target.value })} placeholder="How your career got here" /></Field>
          <Field label="Short bio" hint="Optional, shown on your card"><textarea className="field" rows={2} maxLength={300} value={f.bio} onChange={(e) => set({ bio: e.target.value })} /></Field>
          <TagInput label="Areas of expertise" value={f.expertise} onChange={(v) => set({ expertise: v })} placeholder="Type a skill and press Enter" />
          <div>
            <p className="text-sm font-semibold">Did you move into your field from another one?</p>
            <p className="text-xs text-muted">Students from those backgrounds will see the shared path.</p>
            <div className="mt-2 grid grid-cols-2 gap-3">{BACKGROUND_FIELDS.map((b) => <Card key={b} on={f.transitionFrom.includes(b)} onClick={() => set({ transitionFrom: toggle(f.transitionFrom, b) })} icon={FIELD_ICON[b]} title={b} />)}</div>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-5">
          <SpecialtiesInput value={f.specialties} onChange={(v) => set({ specialties: v })} />
          <TagInput label="Topics you can help with" value={f.canHelp} onChange={(v) => set({ canHelp: v })} placeholder="e.g. Career transitions, Interview prep" />
          <div>
            <p className="text-sm font-semibold">Which student interests would you like to meet?</p>
            <div className="mt-2 grid grid-cols-2 gap-3">{INTERESTS.map((g) => <Card key={g} on={f.interests.includes(g)} onClick={() => set({ interests: toggle(f.interests, g) })} icon={FIELD_ICON[g]} title={g} />)}</div>
          </div>
          <Field label="What kind of students would you enjoy meeting?" hint="Optional"><textarea className="field" rows={2} maxLength={300} value={f.interestedIn} onChange={(e) => set({ interestedIn: e.target.value })} placeholder="e.g. International graduate students changing careers" /></Field>
          <Field label="Your own networking objectives" hint="Optional"><textarea className="field" rows={2} maxLength={500} value={f.networkingObjectives} onChange={(e) => set({ networkingObjectives: e.target.value })} placeholder="e.g. Mentor early-career analysts, give back" /></Field>
        </div>
      )}
      {step === 3 && <LanguagePrefs value={f} onChange={(p) => set(p)} variant="professional" />}
      {step === 4 && (
        <div className="space-y-6">
          <DayPicker value={f.availabilityDays} onChange={(v) => set({ availabilityDays: v })} label="Days you’re open" />
          <TimePicker value={f.times} onChange={(v) => set({ times: v })} />
          <div>
            <p className="text-sm font-semibold">Monthly conversation capacity</p>
            <div className="mt-2 flex items-center gap-3">
              <button type="button" className="btn-ghost !h-11 !w-11 !p-0" aria-label="Decrease capacity" onClick={() => set({ monthlyCapacity: Math.max(1, f.monthlyCapacity - 1) })}><Minus size={16} /></button>
              <span className="w-10 text-center text-2xl font-extrabold" aria-live="polite">{f.monthlyCapacity}</span>
              <button type="button" className="btn-ghost !h-11 !w-11 !p-0" aria-label="Increase capacity" onClick={() => set({ monthlyCapacity: Math.min(20, f.monthlyCapacity + 1) })}><Plus size={16} /></button>
              <span className="text-sm text-muted">conversations per month</span>
            </div>
          </div>
          <p className="rounded-tile bg-cloud p-3 text-xs text-muted">Conversations start free. You can review this later under Availability.</p>
        </div>
      )}
      {step === last && (
        <div className="text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sage text-sage-dark"><Check size={32} aria-hidden /></span>
          <p className="mt-4 text-lg font-bold">{f.firstName} · {f.title}</p>
          <ul className="mt-4 flex flex-wrap justify-center gap-2"><li className="chip">{f.canHelp.length} topics</li><li className="chip">{f.languages.join(" · ")}</li><li className="chip">{f.monthlyCapacity} chats / month</li></ul>
          <p className="mt-5 rounded-tile bg-cloud p-3 text-xs text-muted">This creates a new professional record in the local database. It will not overwrite any existing profile.</p>
          {err && <p role="alert" className="mt-4 rounded-tile bg-peach/60 p-3 text-sm font-semibold">{err}</p>}
        </div>
      )}
    </OnboardShell>
  );
}
