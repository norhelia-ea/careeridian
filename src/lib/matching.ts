// Recommendation logic for both directions (students -> professionals, professionals -> students).
// Two modes with an identical downstream workflow:
//  - baseline: simple deterministic filters/weights, no explanation (kept as the comparison condition).
//  - enhanced: "Enhanced Rules (rule-based)": richer weighted scoring over the real profile attributes plus grounded explanations.
// IMPORTANT: neither mode calls an AI model. "Enhanced Rules" is local, rule-based logic. See aiProvider.ts for the provider interface
// a real model-backed implementation would plug into later.
import type { Explanation, Professional, RecMode, ScoredPro, ScoredStudent, Student } from "../types";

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

export interface Facts {
  sharedInterests: string[];
  industryMatch: boolean; // student lists the professional's functional area as an interest
  sharedLanguages: string[];
  transitionFrom: string | null; // student's background field, if the professional also came from it
  helpMatches: string[]; // canHelp items whose words overlap with what the student wants to learn
  available: boolean;
  dayOverlap: boolean; // student's stated availability overlaps the professional's open days (false when the student gave none)
  speaksPreferred: boolean; // professional speaks the student's preferred first-chat language
  studentSpeaksProPreferred: boolean; // student speaks the professional's preferred language
}

export function facts(student: Student, pro: Professional): Facts {
  const learnTokens = new Set(tokens([student.wantsToLearn, student.networkingObjectives, ...student.goals, student.fieldOfStudy].join(" ")));
  const helpMatches = pro.canHelp.filter((h) => tokens(h).some((t) => learnTokens.has(t)));
  return {
    sharedInterests: inter(student.interests, pro.interests),
    industryMatch: student.interests.includes(pro.field),
    sharedLanguages: inter(student.languages, pro.languages),
    transitionFrom: student.backgroundField && pro.transitionFrom.includes(student.backgroundField) ? student.backgroundField : null,
    helpMatches,
    available: pro.availabilityDays.length > 0 && pro.monthlyCapacity > 0,
    dayOverlap: student.availabilityDays.length > 0 && inter(student.availabilityDays, pro.availabilityDays).length > 0,
    speaksPreferred: !!student.preferredLanguage && pro.languages.includes(student.preferredLanguage),
    studentSpeaksProPreferred: !!pro.preferredLanguage && student.languages.includes(pro.preferredLanguage),
  };
}

// ---- baseline (comparison condition; weights unchanged from the earlier prototype) ----
function baselineScore(student: Student, f: Facts): number {
  const lang = student.preferredLanguage && student.preferSameLanguage ? (f.speaksPreferred ? 3 : 0) : f.sharedLanguages.length ? 2 : 0;
  return (f.industryMatch ? 3 : 0) + f.sharedInterests.length * 2 + lang + (f.available ? 1 : 0);
}
// Same baseline weights from the professional's side: uses the professional's own language preference.
function baselineScoreForPro(pro: Professional, f: Facts): number {
  const lang = pro.preferredLanguage && pro.preferSameLanguage ? (f.studentSpeaksProPreferred ? 3 : 0) : f.sharedLanguages.length ? 2 : 0;
  return (f.industryMatch ? 3 : 0) + f.sharedInterests.length * 2 + lang + (f.available ? 1 : 0);
}

// ---- enhanced rules (simulated; weighted rules, no model) ----
function enhancedScore(student: Student, f: Facts): number {
  let s = f.sharedInterests.length * 1.5 + (f.industryMatch ? 1.5 : 0);
  s += f.helpMatches.length * 2.5; // conversation relevance: what they can help with vs. what the student wants to learn
  if (f.transitionFrom && student.goals.includes("Explore career transitions")) s += 4; // transition fit
  else if (f.transitionFrom) s += 1.5;
  // Language: user-controlled. Prioritized only when the student asked for it; never exclusionary.
  if (student.preferredLanguage && student.preferSameLanguage) s += f.speaksPreferred ? 4 : 0;
  else if (f.sharedLanguages.length) s += 1;
  if (f.available) s += 0.5;
  if (f.dayOverlap) s += 0.5; // both sides have overlapping open days
  return s;
}
function enhancedScoreForPro(pro: Professional, student: Student, f: Facts): number {
  let s = f.sharedInterests.length * 1.5 + (f.industryMatch ? 1.5 : 0);
  s += f.helpMatches.length * 2.5;
  if (f.transitionFrom && student.goals.includes("Explore career transitions")) s += 4;
  else if (f.transitionFrom) s += 1.5;
  if (pro.preferredLanguage && pro.preferSameLanguage) s += f.studentSpeaksProPreferred ? 4 : 0;
  else if (f.sharedLanguages.length) s += 1;
  if (f.dayOverlap) s += 0.5;
  return s;
}

function signalsFrom(f: Facts, enhanced: boolean): string[] {
  const out: string[] = [];
  if (f.sharedInterests.length) out.push(...f.sharedInterests.slice(0, 2));
  else if (f.industryMatch) out.push("Same industry interest");
  const nonEnglish = f.sharedLanguages.filter((l) => l !== "English");
  if (nonEnglish.length) out.push(...nonEnglish.map((l) => `Speaks ${l}`));
  if (enhanced && f.transitionFrom) out.push(`${f.transitionFrom} background`);
  return out.slice(0, 4);
}

// ----- grounded explanations (built ONLY from true overlaps in the two profiles) -----

export function explainForStudent(student: Student, pro: Professional): Explanation {
  const f = facts(student, pro);
  const parts: string[] = [];
  if (f.transitionFrom) {
    const tail = student.goals.includes("Explore career transitions") ? ", which fits your interest in exploring a career transition." : ".";
    parts.push(`${pro.firstName} moved from ${lower(f.transitionFrom)} into ${pro.industry} and now works as a ${lower(pro.title)}${tail}`);
  }
  if (f.helpMatches.length) parts.push(`${pro.firstName} can help with ${lower(list(f.helpMatches))}, which connects to what you want to learn.`);
  if (f.speaksPreferred) parts.push(`${pro.firstName} speaks ${student.preferredLanguage}, the language you picked for a first chat.`);
  else if (f.sharedLanguages.some((l) => l !== "English")) parts.push(`You can both talk in ${list(f.sharedLanguages.filter((x) => x !== "English"))}.`);
  if (parts.length < 3 && f.sharedInterests.length) parts.push(`You share an interest in ${lower(list(f.sharedInterests.slice(0, 2)))}.`);
  if (!parts.length) parts.push(`${pro.firstName} works in ${pro.industry}, an area that may be worth exploring.`);
  return { text: parts.slice(0, 3).join(" "), signals: signalsFrom(f, true), simulated: true };
}

export function explainForPro(student: Student, pro: Professional): Explanation {
  const f = facts(student, pro);
  const parts: string[] = [];
  if (f.transitionFrom) parts.push(`You also moved into your field from ${lower(f.transitionFrom)}, the background ${student.firstName} comes from.`);
  // Never paste the student's own long text back: only name the overlap with what the professional offers.
  if (f.helpMatches.length) parts.push(`${student.firstName} is looking for guidance that overlaps with what you offer: ${lower(list(f.helpMatches.slice(0, 3)))}.`);
  if (pro.preferredLanguage && f.studentSpeaksProPreferred) parts.push(`${student.firstName} speaks ${pro.preferredLanguage}, your preferred language.`);
  else if (f.sharedLanguages.some((l) => l !== "English")) parts.push(`You both speak ${list(f.sharedLanguages.filter((x) => x !== "English"))}.`);
  if (parts.length < 3 && f.sharedInterests.length) parts.push(`You share an interest in ${lower(list(f.sharedInterests.slice(0, 2)))}.`);
  if (!parts.length) parts.push(`${student.firstName} is exploring ${lower(student.interests[0] ?? "new areas")}.`);
  return { text: parts.slice(0, 3).join(" "), signals: signalsFrom(f, true), simulated: true };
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
    .filter((p) => !excludeIds.includes(p.id) && p.id !== student.id)
    .map((pro) => {
      const f = facts(student, pro);
      const enhanced = mode === "enhanced";
      return { pro, score: enhanced ? enhancedScore(student, f) : baselineScore(student, f), signals: signalsFrom(f, enhanced), explanation: enhanced ? explainForStudent(student, pro) : null };
    })
    .sort((a, b) => b.score - a.score || b.pro.years - a.pro.years || a.pro.id.localeCompare(b.pro.id));
}

/** Professional-side discovery: same signals, scored from the professional's point of view. Ties: most recent (stable) id order. */
export function rankStudents(pro: Professional, students: Student[], mode: RecMode, excludeIds: string[]): ScoredStudent[] {
  return students
    .filter((s) => !excludeIds.includes(s.id) && s.id !== pro.id)
    .map((student) => {
      const f = facts(student, pro);
      const enhanced = mode === "enhanced";
      return { student, score: enhanced ? enhancedScoreForPro(pro, student, f) : baselineScoreForPro(pro, f), signals: signalsFrom(f, enhanced), explanation: enhanced ? explainForPro(student, pro) : null };
    })
    .sort((a, b) => b.score - a.score || a.student.id.localeCompare(b.student.id));
}

export function baselineReasonsForPro(student: Student, pro: Professional): string {
  const f = facts(student, pro);
  const r: string[] = [];
  if (f.industryMatch) r.push("field");
  if (f.sharedInterests.length) r.push("interests");
  if (f.sharedLanguages.length) r.push("language");
  return r.length ? `Matches your profile: ${list(r)}.` : "Shown because no closer match was found.";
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

export function insightBulletsForPro(student: Student, pro: Professional): string[] {
  const f = facts(student, pro);
  const out: string[] = [];
  if (f.transitionFrom) out.push(`Shared ${lower(f.transitionFrom)} background`);
  if (f.helpMatches.length) out.push(`Wants help with ${lower(f.helpMatches[0])}`);
  if (pro.preferredLanguage && f.studentSpeaksProPreferred) out.push(`Speaks ${pro.preferredLanguage}, your preferred language`);
  else if (f.sharedLanguages.some((l) => l !== "English")) out.push(`You can both speak ${list(f.sharedLanguages.filter((l) => l !== "English"))}`);
  if (f.sharedInterests.length) out.push(`Shared interest: ${lower(list(f.sharedInterests.slice(0, 2)))}`);
  else if (f.industryMatch) out.push(`Interested in ${lower(pro.field)}`);
  if (!out.length) out.push(`Studying ${student.fieldOfStudy || "at " + student.university || "a related field"}`);
  return out.slice(0, 4);
}
