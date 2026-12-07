// Minimal English/Spanish layer for the Phase 2.2 surfaces (landing, account menu, sign in, onboarding, suggested topics).
// Dictionaries are plain JSON so a test can verify that both languages define exactly the same keys. Older screens stay English-only.
import { useSyncExternalStore } from "react";
import en from "../i18n/en.json";
import es from "../i18n/es.json";
import esUi from "../i18n/es-ui.json";

export type Lang = "en" | "es";
const DICT: Record<Lang, Record<string, string>> = { en, es };
const KEY = "careeridian-lang";
const read = (): Lang => { try { const v = localStorage.getItem(KEY); if (v === "es" || v === "en") return v; } catch { /* storage blocked */ } return "en"; };
let current: Lang = read();
const subs = new Set<() => void>();

export function setLang(l: Lang) {
  current = l;
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  document.documentElement.lang = l;
  subs.forEach((f) => f());
}
export const getLang = () => current;

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let s = DICT[lang][key] ?? DICT.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Hook: returns `t` bound to the current language, the language, and its setter. Re-renders when the language changes. */
export function useI18n() {
  const lang = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => current);
  return { lang, setLang, t: (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars) };
}

/** Spanish for interface text that is still written as an English string in the component (older screens). Falls back to the English text itself.
 *  Components that call it re-render with the language because the app root and the shell subscribe to it. */
const ES_UI = esUi as Record<string, string>;
export function tx(text: string, vars?: Record<string, string | number>): string {
  let s = current === "es" ? ES_UI[text] ?? text : text;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
