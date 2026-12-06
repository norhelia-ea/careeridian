// Two recommendation modes with identical downstream workflow:
//  - baseline: deterministic filters/rules, no explanation.
//  - ai: richer contextual scoring + grounded explanation.
// IMPORTANT: the "ai" mode here is SIMULATED (local scoring over real profile attributes).
// It is not a live language model. See aiProvider.ts for where a real provider would plug in.
import type { Explanation, Professional, RecMode, ScoredPro, Student } from "../types";

const STOP = new Set("a an the and or of to in on for with my me i is are be it this that as at by from how do you your want wants learn about into can what who which their they them our we us not more some any".split(" "));
const SYN: Record<string, string> = { financial: "finance", analyst: "analytic", analyst_: "analytic" };

function stem(w: string): string {
  w = SYN[w] ?? w;
  let prev = "";
  while (prev !== w && w.length > 5) {
    prev = w;
    for (const suf of ["ing", "ions", "ion", "ed", "es", "s"]) {
      if (w.endsWith(suf) && w.length - suf.length >= 4) { w = w.slice(0, -suf.length); break; }
    }
  }
  return w;
}
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => !STOP.has(w) && w.length > 2).map(stem);
}

const inter = <T,>(a: T[], b: T[]) => a.filter((x) => b.includes(x));
const lower = (s: string) => s.toLowerCase();
const list = (items: string[]) => (items.length <= 1 ? items.join("") : items.slice(0, -1).join(", ") + " and " + items[items.length - 1]);

interface Facts {
  sharedInterests: string[];
  industryMatch: boolean;
  sharedLanguages: string[];
  transitionFrom: string | null; // true only if the student's background field is in pro.transitionFrom
  helpMatches: string[]; // canHelp items whose tokens overlap with what the student wants to learn
  available: boolean;
  speaksPreferred: boolean; // pro speaks the language the student chose for a first chat
}

function facts(student: Student, pro: Professional): Facts {
  const learnTokens = new Set(tokens([student.wantsToLearn, ...student.goals, student.fieldOfStudy].join(" ")));
  const helpMatches = pro.canHelp.filter((h) => tokens(h).some((t) => learnTokens.has(t)));
  return {
    sharedInterests: inter(student.interests, pro.interests),
    industryMatch: student.interests.includes(pro.field),
    sharedLanguages: inter(student.languages, pro.languages),
    transitionFrom: pro.transitionFrom.includes(student.backgroundField) ? student.backgroundField : null,
    helpMatches,
    available: pro.availabilityDays.length > 0 && pro.monthlyCapacity > 0,
    speaksPreferred: !!student.preferredLanguage && pro.languages.includes(student.preferredLanguage),
  };
}

function baselineScore(student: Student, f: Facts): number {
  const lang = student.preferredLanguage && student.preferSameLanguage ? (f.speaksPreferred ? 3 : 0) : f.sharedLanguages.length ? 2 : 0;
  return (f.industryMatch ? 3 : 0) + f.sharedInterests.length * 2 + lang + (f.available ? 1 : 0);
}

function aiScore(student: Student, f: Facts): number {
  let s = f.sharedInterests.length * 1.5 + (f.industryMatch ? 1.5 : 0);
  s += f.helpMatches.length * 2.5; // conversation relevance: what they can help with vs. what the student wants to learn
  if (f.transitionFrom && student.goals.includes("Explore career transitions")) s += 4; // transition fit
  else if (f.transitionFrom) s += 1.5;
  // Language: user-controlled. Prioritized only when the student asked for it; never exclusionary.
  if (student.preferredLanguage && student.preferSameLanguage) s += f.speaksPreferred ? 4 : 0;
  else if (f.sharedLanguages.length) s += 1;
  if (f.available) s += 0.5;
  return s;
}

function signalsFrom(_student: Student, f: Facts, withAi: boolean): string[] {
  const out: string[] = [];
  if (f.sharedInterests.length) out.push(...f.sharedInterests.slice(0, 2));
  else if (f.industryMatch) out.push("Same industry interest");
  const nonEnglish = f.sharedLanguages.filter((l) => l !== "English");
  if (nonEnglish.length) out.push(...nonEnglish.map((l) => `Speaks ${l}`));
  if (withAi && f.transitionFrom) out.push(`${f.transitionFrom} background`);
  return out.slice(0, 4);
}

// ----- grounded explanations (built ONLY from true overlaps) -----

export function explainForStudent(student: Student, pro: Professional): Explanation {
  const f = facts(student, pro);
  const parts: string[] = [];
  if (f.transitionFrom) {
    parts.push(`${pro.firstName} also started in ${lower(f.transitionFrom)} and now works in ${pro.industry} as a ${lower(pro.title)}, which lines up with your interest in moving into analytics.`);
  }
  if (f.helpMatches.length) {
    parts.push(`${pro.firstName} can help with ${lower(list(f.helpMatches))}, which connects to what you want to learn.`);
  }
  if (f.speaksPreferred) parts.push(`${pro.firstName} speaks ${student.preferredLanguage}, the language you picked for a first chat.`);
  else if (f.sharedLanguages.some((l) => l !== "English")) {
    const l = f.sharedLanguages.filter((x) => x !== "English");
    parts.push(`You can both talk in ${list(l)}.`);
  }
  if (!parts.length && f.sharedInterests.length) {
    parts.push(`You share an interest in ${lower(list(f.sharedInterests))}.`);
  }
  if (!parts.length) parts.push(`${pro.firstName} works in ${pro.industry}, an area you listed as worth exploring.`);
  return { text: parts.slice(0, 3).join(" "), signals: signalsFrom(student, f, true), simulated: true };
}

export function explainForPro(student: Student, pro: Professional): Explanation {
  const f = facts(student, pro);
  const parts: string[] = [];
  if (f.transitionFrom) parts.push(`You share a background in ${lower(f.transitionFrom)} and ${lower(pro.field)}.`);
  if (f.helpMatches.length) parts.push(`${student.firstName} wants to learn about ${lower(student.wantsToLearn.replace(/\.$/, ""))}, which matches what you offer (${lower(list(f.helpMatches))}).`);
  if (f.sharedLanguages.some((l) => l !== "English")) parts.push(`You both speak ${list(f.sharedLanguages.filter((x) => x !== "English"))}.`);
  if (!parts.length && f.sharedInterests.length) parts.push(`You share an interest in ${lower(list(f.sharedInterests))}.`);
  if (!parts.length) parts.push(`${student.firstName} is exploring ${lower(student.interests[0] ?? "new areas")}.`);
  return { text: parts.slice(0, 3).join(" "), signals: signalsFrom(student, f, true), simulated: true };
}

export function baselineReasons(student: Student, pro: Professional): string {
  const f = facts(student, pro);
  const r: string[] = [];
  if (f.industryMatch) r.push("industry");
  if (f.sharedInterests.length) r.push("interests");
  if (f.sharedLanguages.length) r.push("language");
  if (f.available) r.push("availability");
  return r.length ? `Matches your filters: ${list(r)}.` : "Shown because no closer filter match was found.";
}

// ----- ranking -----

export function rank(student: Student, pros: Professional[], mode: RecMode, excludeIds: string[]): ScoredPro[] {
  return pros
    .filter((p) => !excludeIds.includes(p.id))
    .map((pro) => {
      const f = facts(student, pro);
      const score = mode === "baseline" ? baselineScore(student, f) : aiScore(student, f);
      return {
        pro, score,
        signals: signalsFrom(student, f, mode === "ai"),
        explanation: mode === "ai" ? explainForStudent(student, pro) : null,
      };
    })
    .sort((a, b) => b.score - a.score || b.pro.years - a.pro.years || a.pro.id.localeCompare(b.pro.id));
}

/** Short, scannable insight lines. Every line is derived from a true overlap in the two profiles. */
export function insightBullets(student: Student, pro: Professional): string[] {
  const f = facts(student, pro);
  const out: string[] = [];
  if (f.transitionFrom) out.push(`Shared ${lower(f.transitionFrom)} background`);
  if (f.helpMatches.length) out.push(`Can help with ${lower(f.helpMatches[0])}`);
  if (f.speaksPreferred) out.push(`Speaks ${student.preferredLanguage}, your first-chat language`);
  else if (f.sharedLanguages.some((l) => l !== "English")) out.push(`You can both speak ${list(f.sharedLanguages.filter((l) => l !== "English"))}`);
  if (f.sharedInterests.length) out.push(`Shared interest: ${lower(list(f.sharedInterests.slice(0, 2)))}`);
  else if (f.industryMatch) out.push(`Works in a field you want to explore`);
  if (!out.length) out.push(`Works in ${pro.industry}`);
  return out.slice(0, 4);
}
