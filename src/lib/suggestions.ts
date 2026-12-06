// Deterministic, rule-based topic suggestions (Phase 2.2). NO AI model is involved.
// Each suggestion is derived from words that actually appear in the person's own profile fields, so it is "supported by context".
// A few generic topics are offered separately and are never presented as verified expertise.
// Phase 3 can add an AI-assisted provider that returns more suggestions, while this function stays as the deterministic baseline.
import topics from "../i18n/topics.json";
import type { Lang } from "./i18n";

export interface Suggestion { id: string; label: Record<Lang, string>; generic: boolean }
export interface SuggestionResult { contextual: Suggestion[]; generic: Suggestion[] }

const mk = (id: string, generic: boolean): Suggestion => {
  const t = (topics as Record<string, { en: string; es: string }>)[id];
  if (!t) throw new Error(`unknown topic id ${id}`);
  return { id, label: { en: t.en, es: t.es }, generic };
};
const text = (...parts: (string | string[] | number | undefined)[]) =>
  parts.flatMap((p) => (Array.isArray(p) ? p : [p])).filter((p) => p !== undefined && p !== "").join(" ").toLowerCase();

interface Rule { re: RegExp; ids: string[] }

const PRO_RULES: Rule[] = [
  { re: /compliance|\brisk\b|regulat|audit|\baml\b|plaft|supervis/, ids: ["risk-comp"] },
  { re: /financ|bank|invest|fintech|insurance|asset|capital|portfolio|wealth/, ids: ["fin-careers"] },
  { re: /invest|portfolio|supervis|asset|wealth/, ids: ["invest"] },
  { re: /analytic|\bdata\b|business intelligence|\bbi\b|statistic|insight|reporting/, ids: ["biz-analytics", "data-story"] },
  { re: /\bai\b|artificial|machine learning|generative|\bml\b|\bllm\b/, ids: ["ai-biz"] },
  { re: /governance|responsible|ethic|privacy|data protection/, ids: ["gov-ai"] },
  { re: /market|brand|growth|consumer|advertis|customer/, ids: ["marketing", "mkt-analytics"] },
  { re: /product/, ids: ["product"] },
  { re: /consult|strategy|advis/, ids: ["consulting", "case-prep"] },
  { re: /health|pharma|clinic|medical|hospital/, ids: ["health"] },
  { re: /educat|teach|research|academ|universit|professor/, ids: ["edu-research"] },
  { re: /startup|founder|entrepreneur|venture/, ids: ["startup"] },
  { re: /software|engineer|cloud|cyber|developer|technolog|\bit\b|devops/, ids: ["tech", "tech-interview"] },
];
const STUDENT_RULES: Rule[] = [
  { re: /analytic|\bdata\b|statistic|business intelligence|\bbi\b|science/, ids: ["break-analytics", "data-portfolio", "tech-skills"] },
  { re: /\bai\b|artificial|machine learning|generative/, ids: ["ai-biz"] },
  { re: /financ|account|econom|bank|invest/, ids: ["finance-careers", "fin-careers"] },
  { re: /compliance|\brisk\b|regulat|audit|law|legal/, ids: ["risk-comp"] },
  { re: /market|brand|consumer|advertis|communication/, ids: ["marketing", "mkt-analytics"] },
  { re: /product/, ids: ["product"] },
  { re: /consult|strategy/, ids: ["consulting", "case-prep"] },
  { re: /\bmba\b|business|management|operations|supply/, ids: ["biz-mgmt"] },
  { re: /computer|software|engineer|cyber|information systems|\bit\b|technolog/, ids: ["tech", "tech-skills", "tech-interview"] },
  { re: /health|pharma|public health|clinic/, ids: ["health"] },
  { re: /educat|research|academ/, ids: ["edu-research"] },
  { re: /startup|entrepreneur|venture/, ids: ["startup"] },
];
const GOAL_IDS: Record<string, string[]> = {
  "Explore career paths": ["explore-paths"], "Understand the U.S. job market": ["us-market"], "Learn about an industry": ["industry-exp"],
  "Improve professional communication": ["comm"], "Build meaningful connections": ["networking"], "Explore career transitions": ["transitions", "transferable"],
};

function finish(ids: string[], generic: string[], cap = 9): SuggestionResult {
  const seen = new Set<string>();
  const contextual = ids.filter((i) => !seen.has(i) && seen.add(i)).slice(0, cap).map((i) => mk(i, false));
  const rest = generic.filter((i) => !seen.has(i) && seen.add(i)).map((i) => mk(i, true));
  return { contextual, generic: rest };
}

export interface ProContext { title: string; industry: string; field: string; years: number; specialties: string[]; background: string; expertise: string[]; transitionFrom: string[] }
export function suggestForProfessional(c: ProContext): SuggestionResult {
  const hay = text(c.title, c.industry, c.field, c.specialties, c.background, c.expertise);
  const ids: string[] = [];
  for (const r of PRO_RULES) if (r.re.test(hay)) ids.push(...r.ids);
  if (/\bai\b|artificial|machine learning|generative/.test(hay) && /financ|bank|invest|insurance/.test(hay)) ids.push("ai-fin");
  if (c.transitionFrom.length > 0) ids.push("transitions", "transferable");
  if (c.years >= 8) ids.push("leadership");
  return finish(ids, ["networking", "us-market", "intl-journey", "interviews", "resume"]);
}

export interface StudentContext { fieldOfStudy: string; level: string; backgroundField: string; interests: string[]; goals: string[]; specialties: string[]; background: string }
export function suggestForStudent(c: StudentContext): SuggestionResult {
  const hay = text(c.fieldOfStudy, c.level, c.backgroundField, c.interests, c.specialties, c.background);
  const ids: string[] = [];
  for (const g of c.goals) ids.push(...(GOAL_IDS[g] ?? []));
  for (const r of STUDENT_RULES) if (r.re.test(hay)) ids.push(...r.ids);
  if (c.backgroundField) ids.push("transferable");
  return finish(ids, ["interviews", "networking", "industry-exp", "us-market", "tech-skills"]);
}

/** Case-insensitive duplicate-safe add / remove helpers shared by onboarding and profile editing. */
export const hasTopic = (list: string[], label: string) => list.some((x) => x.toLowerCase() === label.trim().toLowerCase());
export function addTopic(list: string[], label: string, max = 12): string[] {
  const v = label.trim().replace(/\s+/g, " ");
  return !v || v.length > 80 || hasTopic(list, v) || list.length >= max ? list : [...list, v];
}
export const removeTopic = (list: string[], label: string) => list.filter((x) => x.toLowerCase() !== label.toLowerCase());
/** A suggestion counts as selected if either language's label is in the list (so switching language never duplicates it). */
export const suggestionSelected = (list: string[], s: Suggestion) => hasTopic(list, s.label.en) || hasTopic(list, s.label.es);
export const removeSuggestion = (list: string[], s: Suggestion) => removeTopic(removeTopic(list, s.label.en), s.label.es);
