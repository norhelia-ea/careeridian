// Phase 2.2 onboarding: one six-step flow for both roles. Nothing is saved until the final "Create my profile".
// 1 Introduction (name + role) · 2 How to start (manual / resume-assisted, the latter unavailable until Phase 3) · 3 About you ·
// 4 Make it personal (suggested topics) · 5 Conversations (language, availability, price) · 6 Review.
import { ArrowLeft, ArrowRight, Check, Coffee, FileText, GraduationCap, Briefcase, Lock, Minus, Pencil, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProInput, StudentInput } from "../api";
import type { AIStatus } from "../api";
import { api } from "../api";
import { ResumeAssist, type Applied } from "../components/ResumeAssist";
import { Card, DayPicker, Field, SpecialtiesInput, StudentAvailability, TagInput, TimePicker, pill, toggle } from "../components/forms";
import { LanguagePrefs } from "../components/LanguagePrefs";
import { FIELD_ICON, GOAL_META } from "../components/meta";
import { LangSwitch, Logo } from "../components/Shell";
import { TopicPicker, type TopicEvent } from "../components/TopicPicker";
import { BACKGROUND_FIELDS, GOALS, INTERESTS } from "../data/vocab";
import { useI18n, tx } from "../lib/i18n";
import { suggestForProfessional, suggestForStudent } from "../lib/suggestions";
import { useStore } from "../state/store";
import type { Role } from "../types";

const TOTAL = 6;
const STUDENT0: StudentInput = {
  firstName: "", lastName: "", university: "", level: "Master’s", fieldOfStudy: "", background: "", backgroundField: "", interests: [], goals: [], wantsToLearn: "",
  networkingObjectives: "", specialties: [], learnTopics: [], peopleToMeet: [], languages: ["English"], preferredLanguage: "", preferSameLanguage: false, availabilityDays: [], timeWindows: [], meetingFormat: "",
};
const PRO0: ProInput = {
  firstName: "", lastName: "", title: "", industry: "", field: "", years: 0, background: "", bio: "", expertise: [], canHelp: [], interestedIn: "", interests: [],
  transitionFrom: [], networkingObjectives: "", specialties: [], languages: ["English"], preferredLanguage: "", preferSameLanguage: false, availabilityDays: [], times: [], monthlyCapacity: 3, price: 0,
};
const newKey = () => `ob_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export default function Onboard({ presetRole }: { presetRole?: Role }) {
  const { registerStudent, registerPro, go } = useStore();
  const { t, lang, setLang } = useI18n();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<Role | null>(presetRole ?? null);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [method, setMethod] = useState<"manual" | "resume" | null>(null);
  const [s, setS] = useState<StudentInput>(STUDENT0);
  const [p, setP] = useState<ProInput>(PRO0);
  const [ai, setAi] = useState<AIStatus | null>(null);        // live capability status from the backend (never contains a key)
  const [applied, setApplied] = useState(false);               // resume suggestions reviewed and applied by the person
  const [busy, setBusy] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "auto" }); }, [step]);   // a new step always starts at its heading
  const [err, setErr] = useState<string | null>(null);
  const key = useRef(newKey());      // one idempotency key per onboarding attempt: a double submit can never create a second profile
  const t0 = useRef(Date.now());
  const done = useRef(false);

  const ev = useCallback((type: string, extra: Record<string, unknown> = {}) => {
    void api.onboardingEvent(type, { attempt: key.current, lang, ...(role ? { role } : {}), ...extra });
  }, [lang, role]);
  useEffect(() => { ev("onboarding_started"); /* once */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const topicEv = useCallback((type: TopicEvent, payload: Record<string, number>) => ev(type, payload), [ev]);

  useEffect(() => { api.aiStatus().then(setAi).catch(() => setAi(null)); }, []);
  const resumeOk = !!ai?.features.profile.available;
  const resumeWhy = ai ? (ai.features.profile.reason === "budget" ? t("ob2.unavailBudget") : t("ob2.unavailNoKey")) : t("ob2.unavailNoKey");
  const onApply = (a: Applied) => {
    if (a.student) setS((v) => ({ ...v, ...Object.fromEntries(Object.entries(a.student!).filter(([, x]) => x !== "" && !(Array.isArray(x) && x.length === 0))) }));
    if (a.pro) setP((v) => ({ ...v, ...Object.fromEntries(Object.entries(a.pro!).filter(([, x]) => x !== "" && !(Array.isArray(x) && x.length === 0))) }));
    setApplied(true); setStep(2);
  };

  const setStu = (x: Partial<StudentInput>) => setS((v) => ({ ...v, ...x }));
  const setPro = (x: Partial<ProInput>) => setP((v) => ({ ...v, ...x }));
  const isStu = role === "student";

  const sugg = useMemo(() => (isStu
    ? suggestForStudent({ fieldOfStudy: s.fieldOfStudy, level: s.level, backgroundField: s.backgroundField, interests: s.interests, goals: s.goals, specialties: s.specialties, background: s.background })
    : suggestForProfessional({ title: p.title, industry: p.industry, field: p.field, years: p.years, specialties: p.specialties, background: p.background, expertise: p.expertise, transitionFrom: p.transitionFrom })),
  [isStu, s, p]);

  const missing: string[] = [];
  if (step === 0) { if (!first.trim()) missing.push(t("ob1.needName")); if (!role) missing.push(t("ob1.needRole")); }
  if (step === 1 && method !== "manual" && !(method === "resume" && applied)) missing.push(method === "resume" ? t("ra.needApply") : t("ob2.manualT"));
  if (step === 2) {
    if (isStu) { if (!s.fieldOfStudy.trim()) missing.push(t("ob3.needProgram")); }
    else { if (!p.title.trim()) missing.push(t("ob3.needRole")); if (!p.industry.trim()) missing.push(t("ob3.needIndustry")); if (!p.field) missing.push(t("ob3.needArea")); }
  }
  if (step === 3) {
    if (isStu) { if (!s.goals.length && !s.networkingObjectives.trim()) missing.push(t("ob4.needGoal")); if (!s.interests.length) missing.push(t("ob4.needInterest")); }
    else if (!p.canHelp.length) missing.push(t("ob4.needTopic"));
  }
  if (step === 4) {
    const langs = isStu ? s.languages : p.languages;
    if (!langs.length) missing.push(t("ob5.needLang"));
    if (!isStu) { if (!p.availabilityDays.length) missing.push(t("ob5.needDay")); if (!p.times.length) missing.push(t("ob5.needTime")); }
  }

  const next = () => {
    ev("onboarding_step_completed", { step: step + 1, total: TOTAL, ...(method ? { method } : {}) });
    setStep(step + 1);
  };
  const finish = async () => {
    if (busy || done.current) return;
    setBusy(true); setErr(null);
    const r = isStu
      ? await registerStudent({ ...s, firstName: first.trim(), lastName: last.trim() }, key.current)
      : await registerPro({ ...p, firstName: first.trim(), lastName: last.trim(), title: p.title.trim(), industry: p.industry.trim() }, key.current);
    setBusy(false);
    if (!r.ok) { setErr(r.error ?? t("ob6.err")); return; }
    done.current = true;
    ev("registration_completed", { step: TOTAL, total: TOTAL, method: method ?? "manual", durationMs: Math.min(Date.now() - t0.current, 86_400_000) });
    go("discover");
  };

  const stepTitles = [t("ob1.title"), t("ob2.title", { name: first.trim() || "…" }), t("ob3.title"), t("ob4.title"), t("ob5.title"), t("ob6.title")];
  const subs = [t("ob1.sub"), t("ob2.sub"), isStu ? t("ob3.sub.student") : t("ob3.sub.pro"), t("ob4.sub"), isStu ? t("ob5.sub.student") : t("ob5.sub.pro"), t("ob6.sub")];

  return (
    <main className="flex min-h-screen flex-col bg-white lg:flex-row">
      <aside className="flex flex-col gap-6 bg-midnight p-6 text-white lg:sticky lg:top-0 lg:h-screen lg:w-[32%] lg:max-w-[460px] lg:shrink-0 lg:justify-between lg:p-10">
        <div className="flex items-center justify-between"><a href="#/" aria-label={tx("Careeridian home")}><Logo light size="md" /></a><span className="lg:hidden"><LangSwitch lang={lang} setLang={setLang} dark /></span></div>
        <div className="hidden lg:block">
          <h2 className="text-4xl font-extrabold leading-[1.1] tracking-tight">{t("ob.left.h")}</h2>
          <p className="mt-3 text-base text-white/75">{role === "professional" ? t("ob.left.proK") : t("ob.left.studentK")}</p>
          <ol className="mt-8 space-y-3" aria-label={tx("Progress")}>
            {stepTitles.map((_, i) => (
              <li key={i} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-3 text-sm font-semibold ${i === step ? "text-white" : i < step ? "text-white/80" : "text-white/45"}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i < step ? "bg-sage text-midnight" : i === step ? "bg-lavender text-white" : "border border-white/25"}`}>{i < step ? <Check size={14} aria-hidden /> : i + 1}</span>
                {t(`ob.steps.${i + 1}`)}
              </li>
            ))}
          </ol>
        </div>
        <p className="hidden text-sm font-semibold text-peach lg:block">{t("land.tagline")}</p>
      </aside>

      <section className="flex flex-1 flex-col px-5 py-6 sm:px-8 lg:px-14 lg:py-10">
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
          <div className="flex items-center justify-between text-sm">
            <span className="font-bold uppercase tracking-wider text-muted" data-testid="step-label">{t("common.stepOf", { n: step + 1, total: TOTAL })}</span>
            <span className="flex items-center gap-4"><span className="hidden lg:block"><LangSwitch lang={lang} setLang={setLang} /></span><a className="font-semibold text-lavender underline-offset-2 hover:underline" href="#/">{t("common.cancel")}</a></span>
          </div>
          <div className="mt-3 flex gap-2" role="progressbar" aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step + 1} aria-label={tx("Progress")}>{Array.from({ length: TOTAL }).map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-lavender" : "bg-lavender-soft"}`} />)}</div>
          <div className="flex-1 py-7">
            <h1 className="text-3xl font-extrabold tracking-tight lg:text-4xl" data-testid="step-title">{stepTitles[step]}</h1>
            <p className="mt-2 max-w-xl text-base text-muted">{subs[step]}</p>
            {step === 0 && <p className="mt-3 max-w-xl text-xs text-muted" data-testid="proto-notice">{t("proto.notice")}</p>}
            <div className="mt-7">
              {step === 0 && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t("ob1.first")}><input className="field" value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" maxLength={60} data-testid="first-name" /></Field>
                    <Field label={t("ob1.last")} hint={t("ob1.lastHint")}><input className="field" value={last} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" maxLength={60} data-testid="last-name" /></Field>
                  </div>
                  <fieldset>
                    <legend className="text-sm font-semibold">{t("ob1.role")}</legend>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("ob1.role")}>
                      {([["student", GraduationCap, "ob1.student", "ob1.studentD"], ["professional", Briefcase, "ob1.pro", "ob1.proD"]] as const).map(([r, I, tt, dd]) => (
                        <button type="button" key={r} role="radio" aria-checked={role === r} onClick={() => setRole(r)} data-testid={`role-${r}`}
                          className={`relative flex flex-col items-start gap-3 rounded-tile border p-5 text-left transition ${role === r ? "border-lavender bg-lavender-soft/50" : "border-line bg-white hover:border-lavender-soft"}`}>
                          <span className="grid h-11 w-11 place-items-center rounded-xl bg-lavender-soft text-lavender"><I size={22} aria-hidden /></span>
                          <span><span className="block text-lg font-extrabold">{t(tt)}</span><span className="mt-0.5 block text-sm text-muted">{t(dd)}</span></span>
                          {role === r && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-lavender text-white"><Check size={14} aria-hidden /></span>}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}

              {step === 1 && (
                <div className="grid gap-4 md:grid-cols-2">
                  {/* Path A: resume-assisted (optional). Enabled only when the backend reports live AI is configured and within budget. */}
                  {resumeOk ? (
                    <button type="button" onClick={() => { setMethod("resume"); ev("profile_method_selected", { method: "resume" }); }} aria-pressed={method === "resume"} data-testid="method-resume"
                      className={`relative flex flex-col items-start gap-3 rounded-tile border p-5 text-left transition ${method === "resume" ? "border-lavender bg-lavender-soft/50" : "border-line bg-white hover:border-lavender-soft"}`}>
                      <span className="grid h-11 w-11 place-items-center rounded-xl bg-lavender-soft text-lavender"><FileText size={22} aria-hidden /></span>
                      <span><span className="block text-lg font-extrabold">{t("ob2.resumeT")}</span><span className="mt-0.5 block text-sm text-muted">{t("ob2.resumeD")}</span></span>
                      <span className="mt-auto inline-flex rounded-full bg-sage px-3 py-1 text-xs font-bold text-sage-dark">{t("ob2.available")}</span>
                      {method === "resume" && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-lavender text-white"><Check size={14} aria-hidden /></span>}
                    </button>
                  ) : (
                    <div className="relative flex flex-col gap-3 rounded-tile border border-dashed border-line bg-cloud/60 p-5" data-testid="method-resume" aria-disabled="true">
                      <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-muted"><FileText size={22} aria-hidden /></span>
                      <div><p className="text-lg font-extrabold text-midnight/80">{t("ob2.resumeT")}</p><p className="mt-0.5 text-sm text-muted">{t("ob2.resumeD")}</p></div>
                      <p className="mt-auto inline-flex items-center gap-2 self-start rounded-full bg-white px-3 py-1 text-xs font-bold text-muted"><Lock size={12} aria-hidden />{t("ob2.soon")}</p>
                      <p className="text-xs text-muted">{resumeWhy}</p>
                    </div>
                  )}
                  <button type="button" onClick={() => { setMethod("manual"); ev("profile_method_selected", { method: "manual" }); }} aria-pressed={method === "manual"} data-testid="method-manual"
                    className={`relative flex flex-col items-start gap-3 rounded-tile border p-5 text-left transition ${method === "manual" ? "border-lavender bg-lavender-soft/50" : "border-line bg-white hover:border-lavender-soft"}`}>
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-lavender-soft text-lavender"><Coffee size={22} aria-hidden /></span>
                    <span><span className="block text-lg font-extrabold">{t("ob2.manualT")}</span><span className="mt-0.5 block text-sm text-muted">{t("ob2.manualD")}</span></span>
                    <span className="mt-auto inline-flex rounded-full bg-sage px-3 py-1 text-xs font-bold text-sage-dark">{t("ob2.available")}</span>
                    {method === "manual" && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-lavender text-white"><Check size={14} aria-hidden /></span>}
                  </button>
                </div>
              )}
              {step === 1 && method === "resume" && resumeOk && role && (
                <div className="mt-6"><ResumeAssist role={role} first={first} onApply={onApply} ev={ev} onFallback={() => { setMethod("manual"); ev("profile_method_selected", { method: "manual", reason: "resume_declined" }); }} /></div>
              )}
              {step >= 2 && step <= 3 && method === "resume" && applied && <p className="mb-5 rounded-tile bg-lavender-soft/50 p-3 text-sm font-semibold" data-testid="prefill-note">{t("ra.prefilled")}</p>}

              {step === 2 && isStu && (
                <div className="space-y-5">
                  <Field label={t("f.university")}><input className="field" value={s.university} onChange={(e) => setStu({ university: e.target.value })} maxLength={120} /></Field>
                  <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                    <Field label={t("f.level")}><select className="field" value={s.level} onChange={(e) => setStu({ level: e.target.value })}>{["Bachelor’s", "Master’s", "PhD", "Other"].map((l) => <option key={l}>{l}</option>)}</select></Field>
                    <Field label={t("f.program")}><input className="field" value={s.fieldOfStudy} onChange={(e) => setStu({ fieldOfStudy: e.target.value })} maxLength={120} data-testid="program" /></Field>
                  </div>
                  <Field label={t("f.background")} hint={t("f.backgroundHint")}><textarea className="field" rows={3} maxLength={300} value={s.background} onChange={(e) => setStu({ background: e.target.value })} placeholder={t("f.backgroundPh")} data-testid="stu-background" /></Field>
                  <fieldset><legend className="text-sm font-semibold">{t("f.backgroundField")}</legend>
                    <div className="mt-2 flex flex-wrap gap-2">{BACKGROUND_FIELDS.map((b) => <button type="button" key={b} aria-pressed={s.backgroundField === b} onClick={() => setStu({ backgroundField: s.backgroundField === b ? "" : b })} className={pill(s.backgroundField === b)}>{tx(b)}</button>)}</div>
                  </fieldset>
                </div>
              )}
              {step === 2 && !isStu && (
                <div className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t("f.role")}><input className="field" value={p.title} onChange={(e) => setPro({ title: e.target.value })} maxLength={120} placeholder={t("f.rolePh")} data-testid="pro-title" /></Field>
                    <Field label={t("f.industry")}><input className="field" value={p.industry} onChange={(e) => setPro({ industry: e.target.value })} maxLength={120} placeholder={t("f.industryPh")} data-testid="pro-industry" /></Field>
                    <Field label={t("f.area")}><select className="field" value={p.field} onChange={(e) => setPro({ field: e.target.value })} data-testid="pro-field"><option value="">{t("f.choose")}</option>{INTERESTS.map((i) => <option key={i} value={i}>{tx(i)}</option>)}</select></Field>
                    <Field label={t("f.years")}><input type="number" min={0} max={60} className="field" value={p.years} onChange={(e) => setPro({ years: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })} /></Field>
                  </div>
                  <Field label={t("f.background")} hint={t("common.optional")}><textarea className="field" rows={3} maxLength={400} value={p.background} onChange={(e) => setPro({ background: e.target.value })} placeholder={t("f.bgPh")} /></Field>
                  <Field label={t("f.bio")} hint={`${t("common.optional")} · ${t("f.bioHint")}`}><textarea className="field" rows={2} maxLength={300} value={p.bio} onChange={(e) => setPro({ bio: e.target.value })} /></Field>
                </div>
              )}

              {step === 3 && isStu && (
                <div className="space-y-6">
                  <div><p className="text-sm font-semibold">{t("ob4.goals")}</p><div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{GOALS.map((g) => <Card key={g} on={s.goals.includes(g)} onClick={() => setStu({ goals: toggle(s.goals, g) })} icon={GOAL_META[g].icon} title={tx(g)} sub={tx(GOAL_META[g].sub)} />)}</div></div>
                  <div><p className="text-sm font-semibold">{t("ob4.interests")}</p><div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">{INTERESTS.map((g) => <Card key={g} on={s.interests.includes(g)} onClick={() => setStu({ interests: toggle(s.interests, g) })} icon={FIELD_ICON[g]} title={tx(g)} />)}</div></div>
                  <TopicPicker label={t("ob4.topicsStudent")} value={s.learnTopics} onChange={(v) => setStu({ learnTopics: v })} suggestions={sugg} onEvent={topicEv} idPrefix="stu-topics" />
                  <SpecialtiesInput value={s.specialties} onChange={(v) => setStu({ specialties: v })} />
                  <TagInput label={t("ob4.peopleStudent")} value={s.peopleToMeet} onChange={(v) => setStu({ peopleToMeet: v })} placeholder={t("ob4.peoplePh")} />
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label={t("ob4.wants")} hint={method === "resume" && s.wantsToLearn ? t("ob4.wantsAuto") : t("common.optional")}><textarea className="field" rows={3} maxLength={300} value={s.wantsToLearn} onChange={(e) => setStu({ wantsToLearn: e.target.value })} placeholder={t("ob4.wantsPh")} /></Field>
                    <Field label={t("ob4.objectives")} hint={t("ob4.objectivesHint")}><textarea className="field" rows={3} maxLength={500} value={s.networkingObjectives} onChange={(e) => setStu({ networkingObjectives: e.target.value })} /></Field>
                  </div>
                </div>
              )}
              {step === 3 && !isStu && (
                <div className="space-y-6">
                  <TopicPicker label={t("ob4.topicsPro")} value={p.canHelp} onChange={(v) => setPro({ canHelp: v })} suggestions={sugg} onEvent={topicEv} idPrefix="pro-topics" />
                  <SpecialtiesInput value={p.specialties} onChange={(v) => setPro({ specialties: v })} />
                  <TagInput label={t("ob4.expertise")} value={p.expertise} onChange={(v) => setPro({ expertise: v })} placeholder={t("ob4.expertisePh")} />
                  <div><p className="text-sm font-semibold">{t("ob4.proInterests")}</p><p className="text-xs text-muted">{t("ob4.proInterestsHint")}</p>
                    <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">{INTERESTS.map((g) => <Card key={g} on={p.interests.includes(g)} onClick={() => setPro({ interests: toggle(p.interests, g) })} icon={FIELD_ICON[g]} title={tx(g)} />)}</div></div>
                  <div><p className="text-sm font-semibold">{t("ob4.transition")}</p><p className="text-xs text-muted">{t("ob4.transitionHint")}</p>
                    <div className="mt-2 flex flex-wrap gap-2">{BACKGROUND_FIELDS.map((b) => <button type="button" key={b} aria-pressed={p.transitionFrom.includes(b)} onClick={() => setPro({ transitionFrom: toggle(p.transitionFrom, b) })} className={pill(p.transitionFrom.includes(b))}>{b}</button>)}</div></div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label={t("ob4.meet")} hint={t("common.optional")}><textarea className="field" rows={3} maxLength={300} value={p.interestedIn} onChange={(e) => setPro({ interestedIn: e.target.value })} placeholder={t("ob4.meetPh")} /></Field>
                    <Field label={t("ob4.objectives")} hint={t("ob4.objectivesHint")}><textarea className="field" rows={3} maxLength={500} value={p.networkingObjectives} onChange={(e) => setPro({ networkingObjectives: e.target.value })} /></Field>
                  </div>
                </div>
              )}

              {step === 4 && isStu && (
                <div className="space-y-8">
                  <LanguagePrefs value={s} onChange={(x) => setStu(x)} />
                  <StudentAvailability days={s.availabilityDays} windows={s.timeWindows} format={s.meetingFormat} onChange={(x) => setStu(x)} />
                </div>
              )}
              {step === 4 && !isStu && (
                <div className="space-y-8">
                  <LanguagePrefs value={p} onChange={(x) => setPro(x)} variant="professional" />
                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-5">
                      <DayPicker value={p.availabilityDays} onChange={(v) => setPro({ availabilityDays: v })} label={tx("Days you’re open")} />
                      <TimePicker value={p.times} onChange={(v) => setPro({ times: v })} />
                      <p className="rounded-tile bg-cloud p-3 text-xs text-muted">{t("ob5.tz")}</p>
                    </div>
                    <div className="space-y-5">
                      <div><p className="text-sm font-semibold">{t("ob5.duration")}</p><p className="mt-1 text-sm">{t("ob5.durationV")}</p></div>
                      <div>
                        <p className="text-sm font-semibold">{t("ob5.capacity")}</p>
                        <div className="mt-2 flex items-center gap-3">
                          <button type="button" className="btn-ghost !h-11 !w-11 !p-0" aria-label="−" onClick={() => setPro({ monthlyCapacity: Math.max(1, p.monthlyCapacity - 1) })}><Minus size={16} /></button>
                          <span className="w-10 text-center text-2xl font-extrabold" aria-live="polite">{p.monthlyCapacity}</span>
                          <button type="button" className="btn-ghost !h-11 !w-11 !p-0" aria-label="+" onClick={() => setPro({ monthlyCapacity: Math.min(20, p.monthlyCapacity + 1) })}><Plus size={16} /></button>
                          <span className="text-sm text-muted">{t("ob5.perMonth")}</span>
                        </div>
                      </div>
                      <fieldset>
                        <legend className="text-sm font-semibold">{t("ob5.price")}</legend>
                        <div className="mt-2 flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t("ob5.price")}>
                          <button type="button" role="radio" aria-checked={p.price === 0} className={pill(p.price === 0)} onClick={() => setPro({ price: 0 })} data-testid="price-free">{t("ob5.free")}</button>
                          <button type="button" role="radio" aria-checked={p.price > 0} className={pill(p.price > 0)} onClick={() => setPro({ price: p.price > 0 ? p.price : 15 })} data-testid="price-paid">{t("ob5.paid")}</button>
                          {p.price > 0 && <label className="flex items-center gap-1 text-sm font-semibold">$<input type="number" min={1} max={200} className="field !w-24 !py-2" aria-label={t("ob5.price")} value={p.price} onChange={(e) => setPro({ price: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })} /></label>}
                        </div>
                        <p className="mt-2 text-xs text-muted">{t("ob5.priceNote")}</p>
                      </fieldset>
                    </div>
                  </div>
                </div>
              )}

              {step === 5 && (() => {
                type Row = [string, string, number] | { h: string };
                const none = t("ob6.none");
                const list = (x: string[]) => x.join(", ");
                const dayNames = (d: number[]) => d.map((n) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][n]).join(", ");
                const langLine = (l: { languages: string[]; preferredLanguage: string; preferSameLanguage: boolean }) => l.languages.join(" · ");
                const pref = (l: { preferredLanguage: string; preferSameLanguage: boolean }) => l.preferredLanguage ? `${l.preferredLanguage}${l.preferSameLanguage ? ` · ${t("ob6.prio")}` : ""}` : t("ob6.noPref");
                const rows: Row[] = [
                  { h: t("ob6.groupStart") },
                  [t("ob6.name"), [first.trim(), last.trim()].filter(Boolean).join(" "), 0],
                  [t("ob6.joining"), isStu ? t("common.student") : t("common.professional"), 0],
                  [t("ob6.method"), method === "resume" ? t("ob6.resume") : t("ob6.manual"), 1],
                  { h: t("ob6.groupAbout") },
                  ...(isStu
                    ? [[t("f.program"), [s.university, s.level, s.fieldOfStudy].filter(Boolean).join(" · "), 2], [t("ob6.bg"), s.background, 2], [t("ob6.bgField"), s.backgroundField, 2],
                       { h: t("ob6.groupGoals") }, [t("ob4.goals"), list(s.goals), 3], [t("ob6.objectives"), s.networkingObjectives, 3], [t("ob4.interests"), list(s.interests), 3], [t("ob6.specialties"), list(s.specialties), 3],
                       [t("ob6.topics"), list(s.learnTopics), 3], [t("ob6.wants"), s.wantsToLearn, 3], [t("ob6.meet"), list(s.peopleToMeet), 3],
                       { h: t("ob6.groupChats") }, [t("ob6.langs"), langLine(s), 4], [t("ob6.prefLang"), pref(s), 4], [t("ob6.days"), dayNames(s.availabilityDays), 4], [t("ob6.avail"), list(s.timeWindows), 4], [t("ob6.format"), s.meetingFormat, 4]] as Row[]
                    : [[t("f.role"), [p.title, p.industry, p.field, `${p.years}y`].filter(Boolean).join(" · "), 2], [t("ob6.bg"), p.background, 2], [t("ob6.bio"), p.bio, 2],
                       { h: t("ob6.groupGoals") }, [t("ob6.topics"), list(p.canHelp), 3], [t("ob6.specialties"), list(p.specialties), 3], [t("ob4.expertise"), list(p.expertise), 3], [t("ob4.interests"), list(p.interests), 3],
                       [t("ob4.transition"), list(p.transitionFrom), 3], [t("ob6.meet"), p.interestedIn, 3], [t("ob6.objectives"), p.networkingObjectives, 3],
                       { h: t("ob6.groupChats") }, [t("ob6.langs"), langLine(p), 4], [t("ob6.prefLang"), pref(p), 4], [t("ob6.days"), dayNames(p.availabilityDays), 4], [t("ob6.avail"), `${p.times.length} slots · ${p.monthlyCapacity}/mo`, 4], [t("ob6.price"), p.price ? `$${p.price}` : t("common.free"), 4]] as Row[]),
                ];
                return (
                  <div>
                    <dl className="divide-y divide-line rounded-tile border border-line" data-testid="review">
                      {rows.map((row, i) => "h" in row ? (
                        <div key={i} className="bg-cloud px-4 py-2 text-xs font-bold uppercase tracking-wider text-muted">{row.h}</div>
                      ) : (() => { const [k, v, to] = row; return (
                        <div key={i} className="grid grid-cols-[130px_1fr_auto] items-start gap-3 px-4 py-3 text-sm sm:grid-cols-[170px_1fr_auto]">
                          <dt className="font-semibold text-muted">{k}</dt><dd className="min-w-0 break-words font-semibold">{v || none}</dd>
                          <dd>{to > 1 && <button type="button" onClick={() => setStep(to)} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-lavender hover:bg-lavender-soft" aria-label={`${t("common.edit")}: ${k}`}><Pencil size={12} aria-hidden />{t("common.edit")}</button>}</dd>
                        </div>
                      ); })())}
                    </dl>
                    <p className="mt-5 rounded-tile bg-cloud p-3 text-xs text-muted">{t("ob6.note")}</p>
                    {err && <p role="alert" className="mt-4 rounded-tile bg-peach/60 p-3 text-sm font-semibold">{err}</p>}
                  </div>
                );
              })()}
            </div>
          </div>
          <div className="sticky bottom-0 border-t border-line bg-white pb-3 pt-4">
            {missing.length > 0 && step < TOTAL - 1 && <p className="mb-3 text-xs text-muted" aria-live="polite">{t("common.stillNeeded", { list: missing.join(", ") })}</p>}
            <div className="flex items-center justify-between">
              <button className="btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)} data-testid="back"><ArrowLeft size={16} aria-hidden />{t("common.back")}</button>
              {step < TOTAL - 1
                ? <button className="btn-primary !px-8" disabled={missing.length > 0} onClick={next} data-testid="continue">{step === TOTAL - 2 ? t("common.review") : t("common.continue")} <ArrowRight size={16} aria-hidden /></button>
                : <button className="btn-primary !px-8" disabled={busy} onClick={finish} data-testid="create">{busy ? t("ob6.creating") : t("ob6.create")} <ArrowRight size={16} aria-hidden /></button>}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
