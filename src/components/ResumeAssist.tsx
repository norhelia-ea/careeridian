// Smart Profile Builder (Phase 3B). Optional path: career intent -> consent -> upload (PDF/DOCX) -> ONE AI call -> review -> apply.
// Nothing is applied automatically: the person edits the extracted facts and selects suggestion chips; only then do they fill the normal forms.
import { FileText, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ProInput, ProfileDraft, StudentInput, SuggestResult } from "../api";
import { api } from "../api";
import { useI18n } from "../lib/i18n";
import { pill, toggle } from "./forms";
import { INTERESTS } from "../data/vocab";
import { dedupeSimilar } from "../lib/dedupe";
import type { Role } from "../types";

export const STUDENT_INTENTS = ["grow", "transition", "explore", "network", "market"] as const;
export const PRO_INTENTS = ["experience", "support", "network", "perspectives", "emerging"] as const;
// Only intents with an honest equivalent in the app's closed goal list are mapped. "Grow in my current field" has none: it is kept as written in the networking objectives instead of being turned into an unrelated goal.
const GOAL_FOR: Record<string, string> = { transition: "Explore career transitions", explore: "Explore career paths", network: "Build meaningful connections", market: "Understand the U.S. job market" };
const CLOSED: readonly string[] = INTERESTS;

export type Applied = { student?: Partial<StudentInput>; pro?: Partial<ProInput>; counts: { accepted: number; rejected: number; edited: number } };
type Phase = "intent" | "upload" | "working" | "review" | "failed";

/** Textarea that grows to fit its text so long names are never clipped. */
function AutoText({ value, onChange, testId }: { value: string; onChange: (v: string) => void; testId: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px";
  }, [value]);
  return <textarea ref={ref} className="field mt-1 resize-none overflow-hidden" rows={2} value={value} onChange={(e) => onChange(e.target.value)} maxLength={160} data-testid={testId} />;
}

export function ResumeAssist({ role, first, onApply, onFallback, ev }: {
  role: Role; first: string; onApply: (a: Applied) => void; onFallback: () => void; ev: (type: string, extra?: Record<string, unknown>) => void;
}) {
  const { t, lang } = useI18n();
  const isStu = role === "student";
  const intentKeys = isStu ? STUDENT_INTENTS : PRO_INTENTS;
  const [phase, setPhase] = useState<Phase>("intent");
  const [intents, setIntents] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [target, setTarget] = useState("");
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Extract<SuggestResult, { available: true }> | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const busy = useRef(false);   // blocks double submit
  useEffect(() => { ev("resume_consent_shown"); /* once */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rid = useRef<string | null>(null);
  // review state
  const [title, setTitle] = useState(""); const [industry, setIndustry] = useState(""); const [years, setYears] = useState(0); const [school, setSchool] = useState(""); const [program, setProgram] = useState("");
  const [bio, setBio] = useState("");
  const [summary, setSummary] = useState("");
  const [pick, setPick] = useState<Record<string, string[]>>({});
  const [added, setAdded] = useState<Record<string, string>>({});

  const intentLabels = intents.map((k) => t(`ra.int.${isStu ? "s" : "p"}.${k}`));
  const allIntents = [...intentLabels, ...(custom.trim() ? [custom.trim().slice(0, 80)] : [])];
  const groups: [string, string, keyof ProfileDraft["suggestions"]][] = isStu
    ? [["learn", t("ra.g.learn"), "learn"], ["spec", t("ra.g.spec"), "specialties"], ["int", t("ra.g.interests"), "interests"], ["obj", t("ra.g.objectives"), "networkingObjectives"], ["meet", t("ra.g.meet"), "peopleToMeet"]]
    : [["help", t("ra.g.help"), "helpWith"], ["spec", t("ra.g.spec"), "specialties"], ["int", t("ra.g.interests"), "interests"], ["learn", t("ra.g.future"), "learn"], ["meet", t("ra.g.meet"), "peopleToMeet"]];

  const itemsFor = (field: keyof ProfileDraft["suggestions"], k: string): string[] => {
    const base = res!.draft.suggestions[field] as string[];
    if (k !== "int") return base;
    return [...new Set([...base, ...(res!.computed.customInterests ?? []).filter((x) => !CLOSED.includes(x))])];
  };

  const analyze = async () => {
    if (busy.current || !file || !consent) return;
    busy.current = true; setErr(null); setPhase("working");
    ev("resume_processing_attempted");
    try {
      const up = await api.resumeUpload(file);
      rid.current = up.resumeId;
      const r = await api.profileSuggest({ resumeId: up.resumeId, role, firstName: first, intents: allIntents, target, lang });
      if (!r.available) { setFail(r.message); setPhase("failed"); ev("resume_extraction_failed", { reason: r.kind }); return; }
      const d = r.draft;
      setRes(r); setTitle(d.facts.currentRole); setIndustry(d.inferred.industry); setYears(r.computed.years);
      setSchool(d.facts.education[0]?.school ?? ""); setProgram(d.facts.education[0]?.program ?? ""); setBio(d.suggestions.bio); setSummary((d.suggestions.professionalSummary ?? "").trim() || jobsSummary(d.facts.jobs, r.computed.years));
      setPick({}); setPhase("review"); ev("resume_suggestions_reviewed");
      ev("resume_extraction_succeeded", { source: r.source === "cache" ? "cache" : "live" });
    } catch (e) {
      setErr((e as Error).message); setPhase("upload"); ev("resume_extraction_failed", { reason: "upload" });
    } finally { busy.current = false; }
  };

  /** Same deterministic draft the server builds; used only when the server's summary is empty although jobs were extracted, so the review never contradicts the jobs it lists. */
  function jobsSummary(jobs: { title?: string | null; org?: string | null; start?: string | null; end?: string | null }[], yrs: number): string {
    const parts = jobs.slice(0, 3).map((j) => [[j.title, j.org].filter(Boolean).join(" @ "), j.start ? `(${j.start}-${j.end === "present" ? "present" : (j.end ?? "?")})` : ""].filter(Boolean).join(" ")).filter(Boolean);
    return parts.length ? ((yrs ? (lang === "es" ? `Aproximadamente ${yrs} años de experiencia profesional. ` : `About ${yrs} years of professional experience. `) : "") + parts.join("; ")).slice(0, 300) : "";
  }
  const discard = () => { if (rid.current) void api.resumeDiscard(rid.current); rid.current = null; };
  const fallback = () => { discard(); onFallback(); };

  const apply = () => {
    if (!res) return;
    const g = (k: string) => pick[k] ?? [];
    const shown = groups.reduce((n, [k, , f]) => n + itemsFor(f, k).length, 0);
    const accepted = groups.reduce((n, [k]) => n + g(k).length, 0);
    const edited = (title !== res.draft.facts.currentRole ? 1 : 0) + (bio !== res.draft.suggestions.bio ? 1 : 0) + (summary.trim() !== (res.draft.suggestions.professionalSummary ?? "").trim() && (res.draft.suggestions.professionalSummary ?? "").trim() !== "" ? 1 : 0) + (years !== res.computed.years ? 1 : 0);
    const langs = res.draft.facts.languages.filter((l) => ["English", "Spanish", "Mandarin", "Hindi", "Korean", "Portuguese", "French", "Arabic"].includes(l));
    const closedInterests = [...new Set(g("int").filter((x) => CLOSED.includes(x)))];
    const customInterests = g("int").filter((x) => !CLOSED.includes(x));   // never dropped: kept as topics the person is curious about
    const objectives = dedupeSimilar([...g("obj"), ...allIntents, ...(target.trim() ? [`${t("ra.targetShort")}: ${target.trim()}`] : [])]).join("; ").slice(0, 500);
    if (isStu) {
      const goals = intents.map((k) => GOAL_FOR[k]).filter(Boolean);
      const topics = [...new Set([...g("learn"), ...customInterests])];
      const hasWork = res.draft.facts.jobs.length > 0;   // a person with no employment keeps an empty background: current studies are never copied into it
      onApply({ student: { university: school, fieldOfStudy: program || "", background: hasWork ? summary.trim().slice(0, 300) : "", backgroundField: hasWork ? res.computed.backgroundField : "",
        goals, interests: closedInterests, learnTopics: topics, specialties: g("spec"), peopleToMeet: g("meet"), networkingObjectives: objectives,
        wantsToLearn: topics.slice(0, 4).join("; ").slice(0, 300), ...(langs.length ? { languages: langs } : {}) }, counts: { accepted, rejected: shown - accepted, edited } });
    } else {
      onApply({ pro: { title, industry, field: res.computed.backgroundField === "Healthcare" || res.computed.backgroundField === "Education" ? "Other industries" : res.computed.backgroundField, years,
        bio: bio.slice(0, 300), background: (summary.trim() || res.draft.facts.jobs.slice(0, 3).map((j) => [j.title, j.org].filter(Boolean).join(" @ ")).join("; ")).slice(0, 400),
        canHelp: g("help"), specialties: g("spec"), interests: closedInterests, expertise: res.draft.facts.skills.slice(0, 6), interestedIn: g("meet").join("; ").slice(0, 300),
        networkingObjectives: objectives, ...(langs.length ? { languages: langs } : {}) }, counts: { accepted, rejected: shown - accepted, edited } });
    }
    ev("resume_suggestions_accepted", { accepted, rejected: shown - accepted, edited });
    discard();
  };

  const label = res?.label === "cached_ai" ? t("ra.label.cached") : t("ra.label.live");
  return (
    <div className="space-y-5" data-testid="resume-assist">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-lavender-soft px-3 py-1 text-xs font-bold text-lavender"><Sparkles size={12} aria-hidden />{t("ra.badge")}</span>
        <button type="button" className="text-sm font-semibold text-lavender hover:underline" onClick={fallback} data-testid="ra-manual">{t("ra.useManual")}</button>
      </div>

      {(phase === "intent" || phase === "upload" || phase === "working" || phase === "failed") && (
        <fieldset disabled={phase === "working"} className="space-y-3">
          <legend className="text-sm font-semibold">{t("ra.intentQ")}</legend>
          <p className="text-xs text-muted">{t("ra.intentHint")}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("ra.intentQ")}>
            {intentKeys.map((k) => <button type="button" key={k} aria-pressed={intents.includes(k)} onClick={() => { const n = toggle(intents, k); setIntents(n); ev("career_intent_selected", { intents: n.length }); }} className={pill(intents.includes(k))} data-testid={`intent-${k}`}>{t(`ra.int.${isStu ? "s" : "p"}.${k}`)}</button>)}
          </div>
          <input className="field" value={custom} maxLength={80} onChange={(e) => setCustom(e.target.value)} placeholder={t("ra.customPh")} aria-label={t("ra.customPh")} data-testid="intent-custom" />
          {isStu && <input className="field" value={target} maxLength={100} onChange={(e) => setTarget(e.target.value)} placeholder={t("ra.targetPh")} aria-label={t("ra.targetPh")} data-testid="intent-target" />}
        </fieldset>
      )}

      {(phase === "intent" || phase === "upload" || phase === "failed") && (
        <div className="space-y-3 rounded-tile border border-line p-4" data-testid="consent-box" onFocus={() => { /* shown once */ }}>
          <p className="rounded-tile bg-peach/60 p-2.5 text-xs font-semibold" data-testid="ra-proto-notice">{t("ra.protoNotice")}</p>
          <p className="text-sm font-semibold">{t("ra.consentT")}</p>
          <p className="text-sm text-muted">{t("ra.consentBody")}</p>
          <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => { setConsent(e.target.checked); if (e.target.checked) ev("resume_consent_given"); }} data-testid="consent" />{t("ra.consentCheck")}</label>
          <label className="flex flex-col gap-1 text-sm font-semibold">{t("ra.file")}
            <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="field !py-2 font-normal" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErr(null); }} data-testid="resume-file" />
          </label>
          <p className="text-xs text-muted">{t("ra.fileHint")}</p>
          {err && <p role="alert" className="rounded-tile bg-peach/60 p-3 text-sm font-semibold" data-testid="ra-error">{err} <button type="button" className="underline" onClick={fallback}>{t("ra.useManual")}</button></p>}
          {phase === "failed" && <p role="alert" className="rounded-tile bg-peach/60 p-3 text-sm font-semibold" data-testid="ra-fallback">{fail} <span className="block text-xs font-normal">{t("ra.fallbackNote")}</span><button type="button" className="mt-2 btn-primary !px-5" onClick={fallback}>{t("ra.continueManual")}</button></p>}
          <button type="button" className="btn-primary !px-6" disabled={!file || !consent || intents.length + (custom.trim() ? 1 : 0) === 0} onClick={analyze} data-testid="ra-analyze"><FileText size={16} aria-hidden />{t("ra.analyze")}</button>
          {(!file || !consent || intents.length + (custom.trim() ? 1 : 0) === 0) && <p className="text-xs text-muted">{t("ra.needs")}</p>}
        </div>
      )}

      {phase === "working" && <p className="flex items-center gap-2 rounded-tile bg-cloud p-4 text-sm font-semibold" role="status" data-testid="ra-working"><Loader2 className="animate-spin" size={16} aria-hidden />{t("ra.working")}</p>}

      {phase === "review" && res && (
        <div className="space-y-6" data-testid="ra-review">
          <p className="flex flex-wrap items-center gap-2 text-sm"><span className="rounded-full bg-sage px-3 py-1 text-xs font-bold text-sage-dark" data-testid="ra-label">{label}</span><span className="text-muted">{t("ra.reviewNote")}</span></p>
          <section className="space-y-3">
            <h2 className="text-base font-extrabold">{t("ra.facts")}</h2>
            <p className="text-xs text-muted">{t("ra.factsHint")}</p>
            {isStu ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">{t("f.university")}<AutoText value={school} onChange={(v) => setSchool(v.replace(/\n/g, " "))} testId="ra-school" /></label>
                <label className="text-sm font-semibold">{t("f.program")}<AutoText value={program} onChange={(v) => setProgram(v.replace(/\n/g, " "))} testId="ra-program" /></label>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-semibold">{t("f.role")}<input className="field mt-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} data-testid="ra-title" /></label>
                <label className="text-sm font-semibold">{t("f.industry")}<input className="field mt-1" value={industry} onChange={(e) => setIndustry(e.target.value)} maxLength={120} /></label>
                <label className="text-sm font-semibold">{t("ra.yearsCalc")}<input type="number" min={0} max={60} className="field mt-1" value={years} onChange={(e) => setYears(Math.max(0, Math.min(60, Number(e.target.value) || 0)))} /><span className="mt-1 block text-xs font-normal text-muted">{t("ra.yearsNote", { jobs: res.computed.jobsCounted, skipped: res.computed.jobsSkipped })}</span></label>
              </div>
            )}
            {res.draft.facts.education.length > 0 && <ul className="space-y-1 text-sm text-muted">{res.draft.facts.education.slice(0, 3).map((e, i) => <li key={i}>• {[e.program, e.school].filter(Boolean).join(" · ")}{e.end ? ` (${e.status === "expected" ? t("ra.expected") : e.status === "in_progress" ? t("ra.inProgress") : ""}${e.status === "expected" || e.status === "in_progress" ? " " : ""}${e.end})` : ""}</li>)}</ul>}
            {res.draft.facts.jobs.length > 0 && <ul className="space-y-1 text-sm text-muted">{res.draft.facts.jobs.slice(0, 6).map((j, i) => <li key={i}>• {[j.title, j.org].filter(Boolean).join(" · ")}{j.start ? ` (${j.start}–${j.end === "present" ? t("ra.present") : (j.end ?? "?")})` : ""}</li>)}</ul>}
          </section>

          <section className="space-y-2" data-testid="ra-summary">
            <label className="text-sm font-extrabold" htmlFor="ra-summary">{t("ra.summary")}</label>
            <p className="text-xs text-muted">{isStu ? t("ra.summaryHintStu") : t("ra.summaryHintPro")}</p>
            <textarea id="ra-summary" className="field" rows={3} maxLength={isStu ? 300 : 400} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder={isStu ? t("ra.summaryNone") : ""} />
          </section>
          {!isStu && (
            <section className="space-y-2">
              <label className="text-sm font-extrabold" htmlFor="ra-bio">{t("ra.bio")}</label>
              <textarea id="ra-bio" className="field" rows={3} maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} />
            </section>
          )}

          {groups.map(([k, name, field]) => {
            const items = itemsFor(field, k);
            const sel = pick[k] ?? [];
            const extra = sel.filter((x) => !items.includes(x));
            return (
              <section key={k} className="space-y-2" data-testid={`ra-group-${k}`}>
                <h3 className="text-sm font-extrabold">{name}</h3>
                <div className="flex flex-wrap gap-2">
                  {[...items, ...extra].map((x) => <button type="button" key={x} aria-pressed={sel.includes(x)} onClick={() => setPick({ ...pick, [k]: toggle(sel, x) })} className={pill(sel.includes(x))}>{x}</button>)}
                  {items.length === 0 && <span className="text-xs text-muted">{t("ra.noneSuggested")}</span>}
                </div>
                <div className="flex gap-2">
                  <input className="field !py-2" value={added[k] ?? ""} maxLength={60} placeholder={t("ra.addOwn")} aria-label={`${name}: ${t("ra.addOwn")}`} onChange={(e) => setAdded({ ...added, [k]: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Enter" && (added[k] ?? "").trim()) { e.preventDefault(); setPick({ ...pick, [k]: [...new Set([...sel, added[k].trim()])] }); setAdded({ ...added, [k]: "" }); } }} />
                </div>
              </section>
            );
          })}

          {(res.draft.missing.length > 0 || res.draft.ambiguous.length > 0) && (
            <section className="rounded-tile bg-cloud p-4 text-sm" data-testid="ra-missing">
              {res.draft.ambiguous.length > 0 && <><p className="font-bold">{t("ra.ambiguous")}</p><ul className="mt-1 list-disc space-y-0.5 pl-5">{res.draft.ambiguous.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {res.draft.missing.length > 0 && <><p className={`font-bold ${res.draft.ambiguous.length ? "mt-3" : ""}`}>{t("ra.missing")}</p><ul className="mt-1 list-disc space-y-0.5 pl-5">{res.draft.missing.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            </section>
          )}
          <p className="rounded-tile bg-peach/40 p-3 text-xs font-semibold">{t("ra.confirmLater")}</p>
          <p className="text-xs text-muted" data-testid="ra-applynote">{t("ra.applyNote")}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-primary !px-6" onClick={apply} data-testid="ra-apply">{t("ra.apply")}</button>
            <button type="button" className="btn-ghost" onClick={() => { ev("resume_suggestions_rejected"); fallback(); }} data-testid="ra-reject"><X size={14} aria-hidden />{t("ra.rejectAll")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
