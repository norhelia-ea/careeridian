import { LANGUAGES } from "../data/vocab";
import { tx } from "../lib/i18n";

interface V { languages: string[]; preferredLanguage: string; preferSameLanguage: boolean }

/** Three user-controlled questions: languages spoken, first-chat language, and whether to prioritize it. Nothing is inferred. */
export function LanguagePrefs({ value, onChange, variant = "student" }: { value: V; onChange: (patch: Partial<V>) => void; variant?: "student" | "professional" }) {
  const pro = variant === "professional";
  const pill = (on: boolean) => `rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? "border-lavender bg-lavender text-white" : "border-line bg-white hover:border-lavender-soft"}`;
  const toggle = (l: string) => {
    const languages = value.languages.includes(l) ? value.languages.filter((x) => x !== l) : [...value.languages, l];
    onChange({ languages, ...(languages.includes(value.preferredLanguage) ? {} : { preferredLanguage: "", preferSameLanguage: false }) });
  };
  const noPref = value.preferredLanguage === "";
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="text-[15px] font-bold">{tx("Which languages do you speak?")}</legend>
        <div className="mt-3 flex flex-wrap gap-2">{LANGUAGES.map((l) => <button type="button" key={l} aria-pressed={value.languages.includes(l)} className={pill(value.languages.includes(l))} onClick={() => toggle(l)}>{tx(l)}</button>)}</div>
      </fieldset>
      <fieldset>
        <legend className="text-[15px] font-bold">{pro ? tx("Which language do you prefer for conversations?") : tx("Which language would you prefer for your first coffee chat?")}</legend>
        <div className="mt-3 space-y-2">
          {[...value.languages, ""].map((l) => (
            <label key={l || "none"} className={`flex cursor-pointer items-center gap-3 rounded-tile border px-4 py-3 text-sm font-semibold ${value.preferredLanguage === l ? "border-lavender bg-lavender-soft/50" : "border-line bg-white"}`}>
              <input type="radio" name="first-chat-language" className="h-4 w-4 accent-[#6850C9]" checked={value.preferredLanguage === l} onChange={() => onChange({ preferredLanguage: l, ...(l === "" ? { preferSameLanguage: false } : {}) })} />
              {l ? tx(l) : tx("No preference")}
            </label>
          ))}
        </div>
      </fieldset>
      <label className={`flex items-start gap-3 rounded-tile bg-lavender-soft/50 p-4 ${noPref ? "opacity-50" : "cursor-pointer"}`}>
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#6850C9]" disabled={noPref} checked={value.preferSameLanguage && !noPref} onChange={(e) => onChange({ preferSameLanguage: e.target.checked })} />
        <span><span className="block text-sm font-bold">{pro ? tx("Prioritize students who speak my preferred language.") : tx("Prioritize professionals who speak my preferred language.")}</span><span className="block text-xs text-muted">{pro ? tx("You can still discover students who speak other languages.") : tx("You can still discover professionals who speak other languages.")}</span></span>
      </label>
    </div>
  );
}
