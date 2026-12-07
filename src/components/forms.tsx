import { Check, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useI18n, tx } from "../lib/i18n";
import { DAY_NAMES, MEETING_FORMATS, SUGGESTED_SPECIALTIES, TIME_SLOTS, TIME_WINDOWS } from "../data/vocab";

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
  const { t: tr } = useI18n();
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
      <legend className="text-sm font-semibold">{tr("sp.title")} <span className="ml-1 text-xs font-medium text-muted">{tr("sp.optional")}</span></legend>
      <p className="text-xs text-muted">{tr("sp.hint")}</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={tr("sp.group")}>
        {SUGGESTED_SPECIALTIES.map((sp) => <button type="button" key={sp} aria-pressed={has(sp)} onClick={() => onChange(has(sp) ? value.filter((x) => x.toLowerCase() !== sp.toLowerCase()) : value.length < 12 ? [...value, sp] : value)} className={`rounded-full border px-3.5 py-1.5 text-xs font-bold ${has(sp) ? "border-lavender bg-lavender text-white" : "border-line bg-white hover:border-lavender-soft"}`}>{tx(sp)}</button>)}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="field" aria-label={tr("sp.addAria")} maxLength={60} value={text} placeholder={tr("sp.ph")} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} />
        <button type="button" className="btn-ghost !px-4" onClick={add} disabled={!text.trim()}>{tr("sp.add")}</button>
      </div>
      {custom.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label={tx("Custom specialties, added")}>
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
        {DAY_NAMES.map((d, i) => <button type="button" key={d} aria-pressed={value.includes(i)} onClick={() => onChange(toggle(value, i).sort())} className={pill(value.includes(i))}>{tx(d)}</button>)}
      </div>
    </fieldset>
  );
}

export function TimePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{tx("Time slots you can offer")}</legend>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={tx("Time slots")}>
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
        <legend className="text-sm font-semibold">{tx("Best time of day")}</legend>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={tx("Time of day")}>
          {TIME_WINDOWS.map((w) => <button type="button" key={w} aria-pressed={windows.includes(w)} onClick={() => onChange({ timeWindows: toggle(windows, w) })} className={`${pill(windows.includes(w))} capitalize`}>{tx(w)}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">{tx("Preferred meeting format")}</legend>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={tx("Meeting format")}>
          {[{ value: "", label: "No preference" }, ...MEETING_FORMATS].map((m) => <button type="button" role="radio" aria-checked={format === m.value} key={m.value || "none"} onClick={() => onChange({ meetingFormat: m.value })} className={pill(format === m.value)}>{tx(m.label)}</button>)}
        </div>
      </fieldset>
      <p className="text-xs text-muted">{tx("Optional. Used to show where your availability overlaps with a professional's open days. Final times are always picked from the professional's own slots.")}</p>
    </div>
  );
}
