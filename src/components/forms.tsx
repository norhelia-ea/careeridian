import { Check, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DAY_NAMES, MEETING_FORMATS, SUGGESTED_SPECIALTIES, TIME_SLOTS, TIME_WINDOWS } from "../data/vocab";
import { PhotoSlot } from "./Avatar";
import { Logo } from "./Shell";
import { HeroFallback } from "../pages/Landing";

export const pill = (on: boolean) => `rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? "border-lavender bg-lavender text-white" : "border-line bg-white hover:border-lavender-soft"}`;
export const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/** Selectable card (multi-select), used for goals, interests and background fields. */
export function Card({ on, onClick, icon, title, sub }: { on: boolean; onClick: () => void; icon: ReactNode; title: string; sub?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`relative flex flex-col items-start gap-3 rounded-tile border p-4 text-left transition ${on ? "border-lavender bg-lavender-soft/50" : "border-line bg-white hover:border-lavender-soft"}`}>
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-lavender-soft text-lavender">{icon}</span>
      <span><span className="block text-[15px] font-bold leading-snug">{title}</span>{sub && <span className="mt-0.5 block text-sm text-muted">{sub}</span>}</span>
      {on && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-lavender text-white"><Check size={14} aria-hidden /></span>}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block text-sm font-semibold">{label}{hint && <span className="ml-2 text-xs font-medium text-muted">{hint}</span>}<span className="mt-1.5 block">{children}</span></label>;
}

/** Free-text tag list (Enter or comma adds a tag). */
export function TagInput({ label, value, onChange, placeholder, max = 12 }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; max?: number }) {
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim().replace(/,$/, "");
    if (t && !value.includes(t) && value.length < max && t.length <= 80) onChange([...value, t]);
    setText("");
  };
  return (
    <div>
      <label className="block text-sm font-semibold" htmlFor={`tag-${label}`}>{label}</label>
      <div className="mt-1.5 flex gap-2">
        <input id={`tag-${label}`} className="field" value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} onBlur={add} />
        <button type="button" className="btn-ghost !px-4" onClick={add} disabled={!text.trim()}>Add</button>
      </div>
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label={`${label}, added`}>
          {value.map((t) => (
            <li key={t} className="chip">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="-mr-1 grid h-5 w-5 place-items-center rounded-full hover:bg-white/60"><X size={12} /></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Optional specialties: pick from suggestions and/or type your own (max 12, 60 characters each). */
export function SpecialtiesInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const has = (t: string) => value.some((x) => x.toLowerCase() === t.toLowerCase());
  const add = () => {
    const t = text.trim().replace(/,$/, "").replace(/\s+/g, " ");
    if (t && !has(t) && value.length < 12 && t.length <= 60) onChange([...value, SUGGESTED_SPECIALTIES.find((x) => x.toLowerCase() === t.toLowerCase()) ?? t]);
    setText("");
  };
  const custom = value.filter((x) => !(SUGGESTED_SPECIALTIES as readonly string[]).includes(x));
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Specialties <span className="ml-1 text-xs font-medium text-muted">Optional</span></legend>
      <p className="text-xs text-muted">Pick any that fit, or add your own. They appear on your profile and are kept separate from the broad interest categories.</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Suggested specialties">
        {SUGGESTED_SPECIALTIES.map((sp) => <button type="button" key={sp} aria-pressed={has(sp)} onClick={() => onChange(has(sp) ? value.filter((x) => x.toLowerCase() !== sp.toLowerCase()) : value.length < 12 ? [...value, sp] : value)} className={`rounded-full border px-3.5 py-1.5 text-xs font-bold ${has(sp) ? "border-lavender bg-lavender text-white" : "border-line bg-white hover:border-lavender-soft"}`}>{sp}</button>)}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="field" aria-label="Add a custom specialty" maxLength={60} value={text} placeholder="Add your own, e.g. Supply chain analytics" onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} />
        <button type="button" className="btn-ghost !px-4" onClick={add} disabled={!text.trim()}>Add</button>
      </div>
      {custom.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="Custom specialties, added">
          {custom.map((t) => <li key={t} className="chip">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="-mr-1 grid h-5 w-5 place-items-center rounded-full hover:bg-white/60"><X size={12} /></button></li>)}
        </ul>
      )}
    </fieldset>
  );
}

export function DayPicker({ value, onChange, label = "Days available" }: { value: number[]; onChange: (v: number[]) => void; label?: string }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={label}>
        {DAY_NAMES.map((d, i) => <button type="button" key={d} aria-pressed={value.includes(i)} onClick={() => onChange(toggle(value, i).sort())} className={pill(value.includes(i))}>{d}</button>)}
      </div>
    </fieldset>
  );
}

export function TimePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Time slots you can offer</legend>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Time slots">
        {TIME_SLOTS.map((t) => <button type="button" key={t} aria-pressed={value.includes(t)} onClick={() => onChange(toggle(value, t).sort())} className={`rounded-full border px-3.5 py-1.5 text-xs font-bold ${value.includes(t) ? "border-lavender bg-lavender text-white" : "border-line bg-white"}`}>{t}</button>)}
      </div>
    </fieldset>
  );
}

export function StudentAvailability({ days, windows, format, onChange }: { days: number[]; windows: string[]; format: string; onChange: (p: { availabilityDays?: number[]; timeWindows?: string[]; meetingFormat?: string }) => void }) {
  return (
    <div className="space-y-6">
      <DayPicker value={days} onChange={(v) => onChange({ availabilityDays: v })} />
      <fieldset>
        <legend className="text-sm font-semibold">Best time of day</legend>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Time of day">
          {TIME_WINDOWS.map((w) => <button type="button" key={w} aria-pressed={windows.includes(w)} onClick={() => onChange({ timeWindows: toggle(windows, w) })} className={`${pill(windows.includes(w))} capitalize`}>{w}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">Preferred meeting format</legend>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Meeting format">
          {[{ value: "", label: "No preference" }, ...MEETING_FORMATS].map((m) => <button type="button" role="radio" aria-checked={format === m.value} key={m.value || "none"} onClick={() => onChange({ meetingFormat: m.value })} className={pill(format === m.value)}>{m.label}</button>)}
        </div>
      </fieldset>
      <p className="text-xs text-muted">Optional. Used to show where your availability overlaps with a professional's open days. Final times are always picked from the professional's own slots.</p>
    </div>
  );
}

/** Left brand panel + right content area shared by both onboarding flows. */
export function OnboardShell({ step, total, title, sub, children, footer, kicker }: { step: number; total: number; title: string; sub: string; children: ReactNode; footer: ReactNode; kicker: string }) {
  return (
    <main className="flex min-h-screen flex-col bg-white lg:flex-row">
      <aside className="relative flex flex-col bg-midnight p-6 text-white lg:min-h-screen lg:w-[42%] lg:p-12">
        <a href="#/" aria-label="Careeridian home"><Logo light size="md" /></a>
        <div className="hidden flex-1 flex-col justify-center lg:flex">
          <h2 className="text-5xl font-extrabold leading-[1.08] tracking-tight">Great careers begin with good conversations.</h2>
          <p className="mt-4 text-lg text-white/75">{kicker}</p>
          <PhotoSlot src="/hero-onboarding.jpg" alt="Two people having a coffee chat" className="mt-8 aspect-[4/3] max-h-[340px] w-full rounded-card"><HeroFallback compact /></PhotoSlot>
        </div>
        <p className="mt-6 hidden text-sm font-semibold text-peach lg:block">Professional connections without borders.</p>
      </aside>
      <section className="flex flex-1 flex-col px-6 py-8 lg:px-16 lg:py-10">
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
          <div className="flex items-center justify-between text-sm"><span className="font-bold uppercase tracking-wider text-muted">Step {step + 1} of {total}</span><a className="font-semibold text-lavender underline-offset-2 hover:underline" href="#/">Cancel</a></div>
          <ol className="mt-3 flex gap-2" aria-label="Progress">{Array.from({ length: total }).map((_, i) => <li key={i} aria-current={i === step ? "step" : undefined} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-lavender" : "bg-lavender-soft"}`} />)}</ol>
          <div className="flex flex-1 flex-col justify-center py-8">
            <h1 className="text-3xl font-extrabold tracking-tight lg:text-4xl">{title}</h1>
            <p className="mt-2 text-base text-muted">{sub}</p>
            <div className="mt-7">{children}</div>
          </div>
          <div className="border-t border-line pt-5">{footer}</div>
        </div>
      </section>
    </main>
  );
}
