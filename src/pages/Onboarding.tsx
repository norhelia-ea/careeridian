// Student registration + onboarding. Nothing is saved until the last step; then a NEW student record is created.
import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, BarChart3, Briefcase, Check, Compass, Cpu, Globe, GraduationCap, Handshake, Landmark, Layers, Lightbulb, Megaphone, MessagesSquare, PieChart, Route, Users } from "lucide-react";
import { Card, Field, OnboardShell, SpecialtiesInput, StudentAvailability, toggle } from "../components/forms";
import { LanguagePrefs } from "../components/LanguagePrefs";
import { BACKGROUND_FIELDS, GOALS, INTERESTS } from "../data/vocab";
import { useStore } from "../state/store";
import type { StudentInput } from "../api";

export const GOAL_META: Record<string, { icon: ReactNode; sub: string }> = {
  "Explore career paths": { icon: <Compass size={20} />, sub: "Discover what’s possible." },
  "Understand the U.S. job market": { icon: <Briefcase size={20} />, sub: "Learn how things work here." },
  "Learn about an industry": { icon: <Lightbulb size={20} />, sub: "Get an insider’s perspective." },
  "Improve professional communication": { icon: <MessagesSquare size={20} />, sub: "Feel more confident." },
  "Build meaningful connections": { icon: <Users size={20} />, sub: "Grow your professional circle." },
  "Explore career transitions": { icon: <Route size={20} />, sub: "Find your next direction." },
};
export const FIELD_ICON: Record<string, ReactNode> = {
  "Data Analytics": <BarChart3 size={18} />, "Business Intelligence": <PieChart size={18} />, Finance: <Landmark size={18} />, Technology: <Cpu size={18} />,
  Marketing: <Megaphone size={18} />, Consulting: <Handshake size={18} />, "Product Management": <Layers size={18} />, "Other industries": <Globe size={18} />,
  Healthcare: <Lightbulb size={18} />, Education: <GraduationCap size={18} />,
};

const EMPTY: StudentInput = {
  firstName: "", lastName: "", university: "", level: "Master’s", fieldOfStudy: "", background: "", backgroundField: "", interests: [], goals: [], wantsToLearn: "",
  networkingObjectives: "", specialties: [], languages: ["English"], preferredLanguage: "", preferSameLanguage: false, availabilityDays: [], timeWindows: [], meetingFormat: "",
};
const TITLES = ["Let’s get to know you.", "Where are you coming from?", "What brings you here?", "What are you curious about?", "Connect in your comfort zone.", "When can you meet?"];
const SUBS = ["A little about you goes a long way.", "Your professional background helps people relate to your story.", "Choose what matters most to you.", "Pick the industries you’d like to explore.", "Great conversations start with feeling understood.", "Optional, and you can change it any time."];

export default function Onboarding() {
  const { registerStudent, go } = useStore();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<StudentInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<StudentInput>) => setF((x) => ({ ...x, ...p }));
  const last = TITLES.length;

  const missing: string[] = [];
  if (step === 0) { if (!f.firstName.trim()) missing.push("first name"); if (!f.fieldOfStudy.trim()) missing.push("field of study"); }
  if (step === 2 && f.goals.length === 0) missing.push("at least one goal");
  if (step === 3 && f.interests.length === 0) missing.push("at least one interest");
  if (step === 4 && f.languages.length === 0) missing.push("at least one language");

  const finish = async () => {
    setBusy(true); setErr(null);
    const r = await registerStudent({ ...f, firstName: f.firstName.trim() });
    setBusy(false);
    if (!r.ok) setErr(r.error ?? "Could not create your profile"); else go("discover");
  };

  return (
    <OnboardShell step={Math.min(step, last - 1)} total={last} kicker="Let’s find people who understand your journey."
      title={step < last ? TITLES[step] : "Your next connection is waiting."} sub={step < last ? SUBS[step] : "You choose who to reach out to, and they choose too."}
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
          <Field label="First name"><input className="field" value={f.firstName} onChange={(e) => set({ firstName: e.target.value })} autoComplete="given-name" maxLength={60} /></Field>
          <Field label="Last name" hint="Optional. Only you can see it."><input className="field" value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} autoComplete="family-name" maxLength={60} /></Field>
          <Field label="University"><input className="field" value={f.university} onChange={(e) => set({ university: e.target.value })} maxLength={120} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Level"><select className="field" value={f.level} onChange={(e) => set({ level: e.target.value })}>{["Bachelor’s", "Master’s", "PhD", "Other"].map((l) => <option key={l}>{l}</option>)}</select></Field>
            <Field label="Field of study"><input className="field" value={f.fieldOfStudy} onChange={(e) => set({ fieldOfStudy: e.target.value })} maxLength={120} /></Field>
          </div>
        </div>
      )}
      {step === 1 && (
        <div className="space-y-5">
          <Field label="Professional background" hint="Optional"><textarea className="field" rows={3} maxLength={300} value={f.background} onChange={(e) => set({ background: e.target.value })} placeholder="e.g. 3 years in marketing at a retail company" /></Field>
          <div>
            <p className="text-sm font-semibold">Which field was that in?</p>
            <div className="mt-2 grid grid-cols-2 gap-3">{BACKGROUND_FIELDS.map((b) => <Card key={b} on={f.backgroundField === b} onClick={() => set({ backgroundField: f.backgroundField === b ? "" : b })} icon={FIELD_ICON[b]} title={b} />)}</div>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">{GOALS.map((g) => <Card key={g} on={f.goals.includes(g)} onClick={() => set({ goals: toggle(f.goals, g) })} icon={GOAL_META[g].icon} title={g} sub={GOAL_META[g].sub} />)}</div>
          <p className="text-sm text-muted" aria-live="polite">{f.goals.length} {f.goals.length === 1 ? "goal" : "goals"} selected</p>
          <Field label="What do you want to learn?" hint="Optional"><textarea className="field" rows={2} maxLength={300} value={f.wantsToLearn} onChange={(e) => set({ wantsToLearn: e.target.value })} placeholder="e.g. How marketers move into analytics roles" /></Field>
          <Field label="Anything else you’d like from networking?" hint="Optional, in your own words"><textarea className="field" rows={2} maxLength={500} value={f.networkingObjectives} onChange={(e) => set({ networkingObjectives: e.target.value })} /></Field>
        </div>
      )}
      {step === 3 && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3">{INTERESTS.map((g) => <Card key={g} on={f.interests.includes(g)} onClick={() => set({ interests: toggle(f.interests, g) })} icon={FIELD_ICON[g]} title={g} />)}</div>
          <SpecialtiesInput value={f.specialties} onChange={(v) => set({ specialties: v })} />
        </div>
      )}
      {step === 4 && <LanguagePrefs value={f} onChange={(p) => set(p)} />}
      {step === 5 && <StudentAvailability days={f.availabilityDays} windows={f.timeWindows} format={f.meetingFormat} onChange={(p) => set(p)} />}
      {step === last && (
        <div className="text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sage text-sage-dark"><Check size={32} aria-hidden /></span>
          <p className="mt-4 text-lg font-bold">{f.firstName}, you’re ready.</p>
          <ul className="mt-4 flex flex-wrap justify-center gap-2"><li className="chip">{f.goals.length} goals</li><li className="chip">{f.interests.length} interests</li>{f.specialties.length > 0 && <li className="chip">{f.specialties.length} specialties</li>}<li className="chip">{f.languages.join(" · ")}</li><li className="chip">{f.preferredLanguage ? `First chat in ${f.preferredLanguage}` : "No language preference"}</li></ul>
          <p className="mt-5 rounded-tile bg-cloud p-3 text-xs text-muted">This creates a new student record in the local database. It will not overwrite any existing profile.</p>
          {err && <p role="alert" className="mt-4 rounded-tile bg-peach/60 p-3 text-sm font-semibold">{err}</p>}
        </div>
      )}
    </OnboardShell>
  );
}
