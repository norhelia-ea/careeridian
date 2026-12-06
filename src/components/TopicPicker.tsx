// Topic chips with deterministic suggestions. Suggestions are only OFFERED: nothing is added until the person selects it, custom topics are
// allowed, duplicates are blocked case-insensitively and everything stays in the parent's state (so it survives back/forward and changed inputs).
import { Plus, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";
import { addTopic, hasTopic, removeSuggestion, removeTopic, suggestionSelected, type Suggestion, type SuggestionResult } from "../lib/suggestions";

export type TopicEvent = "topic_suggestions_shown" | "topic_suggestions_selected" | "topic_custom_added";

export function TopicPicker({ label, value, onChange, suggestions, max = 12, onEvent, idPrefix = "topics" }: {
  label: string; value: string[]; onChange: (v: string[]) => void; suggestions: SuggestionResult; max?: number; onEvent?: (type: TopicEvent, payload: Record<string, number>) => void; idPrefix?: string;
}) {
  const { t, lang } = useI18n();
  const [text, setText] = useState("");
  const shownFor = useRef("");
  const sig = suggestions.contextual.map((s) => s.id).join(",");
  useEffect(() => {
    if (shownFor.current === sig) return;
    shownFor.current = sig;
    if (suggestions.contextual.length + suggestions.generic.length > 0) onEvent?.("topic_suggestions_shown", { shown: suggestions.contextual.length + suggestions.generic.length });
  }, [sig, suggestions, onEvent]);

  const toggle = (s: Suggestion) => {
    if (suggestionSelected(value, s)) { onChange(removeSuggestion(value, s)); return; }
    const next = addTopic(value, s.label[lang], max);
    if (next !== value) { onChange(next); onEvent?.("topic_suggestions_selected", { selected: next.length }); }
  };
  const addCustom = () => {
    const v = text.trim();
    setText("");
    if (!v) return;
    const next = addTopic(value, v, max);
    if (next !== value) { onChange(next); onEvent?.("topic_custom_added", { custom: 1 }); }
  };
  const chip = (s: Suggestion) => {
    const on = suggestionSelected(value, s);
    return (
      <button type="button" key={s.id} aria-pressed={on} onClick={() => toggle(s)} data-testid="suggested-topic"
        className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${on ? "border-lavender bg-lavender text-white" : "border-line bg-white hover:border-lavender-soft"}`}>{s.label[lang]}</button>
    );
  };
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="rounded-tile border border-line bg-cloud/60 p-4">
        <p className="flex items-center gap-2 text-sm font-bold"><Sparkles size={15} className="text-lavender" aria-hidden />{t("tp.title")}</p>
        <p className="mt-0.5 text-xs text-muted">{t("tp.note")}</p>
        {suggestions.contextual.length > 0
          ? <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t("tp.title")}>{suggestions.contextual.map(chip)}</div>
          : <p className="mt-3 text-xs text-muted">{t("tp.none")}</p>}
        {suggestions.generic.length > 0 && (<>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-muted">{t("tp.generic")}</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t("tp.generic")}>{suggestions.generic.map(chip)}</div>
        </>)}
      </div>
      <div>
        <label htmlFor={`${idPrefix}-custom`} className="text-xs font-semibold text-muted">{t("tp.add")}</label>
        <div className="mt-1 flex gap-2">
          <input id={`${idPrefix}-custom`} className="field" value={text} maxLength={80} placeholder={t("tp.addPh")} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addCustom(); } }} />
          <button type="button" className="btn-ghost !px-4" onClick={addCustom} disabled={!text.trim() || hasTopic(value, text) || value.length >= max}><Plus size={14} aria-hidden />{t("common.add")}</button>
        </div>
      </div>
      <div aria-live="polite">
        <p className="text-xs font-semibold text-muted">{t("tp.yours")} ({value.length}/{max})</p>
        {value.length === 0 ? <p className="mt-1 text-xs text-muted">{t("tp.empty")}</p> : (
          <ul className="mt-2 flex flex-wrap gap-2" data-testid="selected-topics">
            {value.map((x) => <li key={x} className="chip">{x}<button type="button" aria-label={t("tp.remove", { name: x })} onClick={() => onChange(removeTopic(value, x))} className="-mr-1 grid h-5 w-5 place-items-center rounded-full hover:bg-white/60"><X size={12} /></button></li>)}
          </ul>
        )}
      </div>
    </fieldset>
  );
}
