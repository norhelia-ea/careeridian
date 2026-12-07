// Bidirectional discovery: students see professionals, professionals see students. Eligibility (no self, no existing request/match,
// no passes, professional not at capacity) is decided by the API; ranking is done by the selected matching provider.
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { BACKGROUND_FIELDS, INTERESTS, LANGUAGES } from "../data/vocab";
import { providerFor } from "../lib/aiProvider";
import { usedThisMonth } from "../lib/capacity";
import { useSession } from "../state/store";
import { ProfileCard, StudentCard } from "../components/ProfileCard";
import { WhyPanel, WhyPanelPro } from "../components/WhyPanel";
import { Empty } from "../components/Shell";
import { FilterMenu } from "../components/FilterMenu";
import { LiveInsight, useLiveRank } from "../components/LiveRank";
import { useI18n, tx } from "../lib/i18n";

interface Filters { industry: string; language: string; interest: string; availability: string; price: string; background: string }
const NONE: Filters = { industry: "", language: "", interest: "", availability: "", price: "", background: "" };
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useLeave(onDone: (kind: "pass" | "connect") => Promise<void>) {
  const [leaving, setLeaving] = useState<"pass" | "connect" | null>(null);
  const act = (kind: "pass" | "connect") => {
    if (leaving) return;
    setLeaving(kind);
    setTimeout(async () => { await onDone(kind); setLeaving(null); }, reduced() ? 0 : 250);
  };
  return { leaving, act };
}

const Greeting = ({ name, sub }: { name: string; sub: string }) => {
  const h = new Date().getHours();
  return (
    <header className="mb-4">
      <h1 className="text-3xl font-extrabold tracking-tight lg:text-4xl">{h < 12 ? tx("Good morning") : h < 18 ? tx("Good afternoon") : tx("Good evening")}, {name}.</h1>
      <p className="mt-1 text-base text-muted">{sub}</p>
    </header>
  );
};

const SentBanner = ({ text }: { text: string }) => (
  <div role="status" className="pop mb-4 flex items-start gap-3 rounded-tile border border-sage-dark/20 bg-sage px-5 py-3">
    <CheckCircle2 className="mt-0.5 shrink-0 text-sage-dark" size={20} aria-hidden /><p className="text-sm">{text}</p>
  </div>
);

export default function Discover() {
  const { state } = useSession();
  return state.role === "student" ? <StudentDiscover /> : <ProDiscover />;
}

function StudentDiscover() {
  const { state, dispatch, student, go } = useSession();
  const me = student!;
  const [filters, setFilters] = useState<Filters>(NONE);
  const [sent, setSent] = useState<string | null>(null);
  const { leaving, act } = useLeave(async (kind) => {
    const pro = current?.pro; if (!pro) return;
    if (kind === "pass") await dispatch({ t: "pass", targetId: pro.id });
    else { const r = await dispatch({ t: "connect", targetId: pro.id, rankMethod: live.method, rankPosition: live.positionOf(pro.id) }); if (r.ok && !r.mutual) setSent(pro.firstName); }
  });

  const candidates = useMemo(() => state.pros.filter((p) => state.eligible.includes(p.id)), [state.pros, state.eligible]);
  const industries = useMemo(() => Array.from(new Set(state.pros.map((p) => p.industry))).sort(), [state.pros]);
  const base = useMemo(() => providerFor(state.mode).rankForStudent(me, candidates, []).filter(({ pro }) =>
    (!filters.industry || pro.industry === filters.industry) &&
    (!filters.language || pro.languages.includes(filters.language)) &&
    (!filters.interest || pro.interests.includes(filters.interest)) &&
    (!filters.availability || (filters.availability === "weekdays" && pro.availabilityDays.some((d) => d >= 1 && d <= 5))) &&
    (!filters.price || (filters.price === "free" ? pro.price === 0 : pro.price > 0))), [me, candidates, state.mode, filters]);
  const { t } = useI18n();
  const live = useLiveRank(base, (x) => x.pro.id, me.id, me, JSON.stringify(filters), state.mode === "baseline" ? t("label.baseline") : t("label.enhanced"), state.mode === "baseline" ? "baseline" : "enhanced");
  const queue = live.view;

  const current = queue[0];
  useEffect(() => { if (current) void dispatch({ t: "viewed", targetId: current.pro.id }); }, [current?.pro.id, state.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(null), 4500); return () => clearTimeout(t); }, [sent]);

  const filtered = Object.values(filters).some(Boolean);
  const set = (k: keyof Filters) => (v: string) => setFilters({ ...filters, [k]: v });
  return (
    <div>
      <Greeting name={me.firstName} sub={tx("Your next great conversation could be right here.")} />
      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label={tx("Filters")}>
        <button onClick={() => setFilters(NONE)} aria-pressed={!filtered} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${!filtered ? "bg-lavender text-white" : "border border-line bg-white hover:border-lavender-soft"}`}>{tx("For you")}</button>
        <FilterMenu label={tx("Industry")} value={filters.industry} options={industries.map((i) => ({ value: i, label: tx(i) }))} onChange={set("industry")} />
        <FilterMenu label={tx("Language")} value={filters.language} options={LANGUAGES.map((i) => ({ value: i, label: tx(i) }))} onChange={set("language")} />
        <FilterMenu label={tx("Interests")} value={filters.interest} options={INTERESTS.map((i) => ({ value: i, label: tx(i) }))} onChange={set("interest")} />
        <FilterMenu label={tx("Availability")} value={filters.availability} options={[{ value: "weekdays", label: tx("Has weekday slots") }]} onChange={set("availability")} />
        <FilterMenu label={tx("Free or paid")} value={filters.price} options={[{ value: "free", label: tx("Free") }, { value: "paid", label: tx("Paid") }]} onChange={set("price")} />
      </div>
      {live.bar}
      {sent && <SentBanner text={`Request sent to ${sent}. You’ll be connected only if they accept too. Until then it stays pending in My Connections.`} />}
      {!current ? (
        <Empty title={filtered ? "No one matches those filters" : "You’ve met everyone for now"} text={filtered ? "Try clearing a filter to see more people." : "New professionals join all the time. Check My Connections to see where your requests stand."}>
          {filtered ? <button className="btn-primary" onClick={() => setFilters(NONE)}>{tx("Clear filters")}</button> : <button className="btn-primary" onClick={() => go("matches")}>{tx("Go to My Connections")}</button>}
        </Empty>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <ProfileCard key={current.pro.id} pro={current.pro} leaving={leaving} disabled={!!leaving} saved={state.saved.includes(current.pro.id)}
            onPass={() => act("pass")} onConnect={() => act("connect")} onSave={() => dispatch({ t: "save", targetId: current.pro.id })} />
          <div className="space-y-4">
            {live.live && live.itemFor(current.pro.id) && <LiveInsight item={live.itemFor(current.pro.id)!} total={live.live.order.length} cached={live.live.label === "cached_ai"} />}
            <WhyPanel current={current} student={me} mode={state.mode} next={queue.slice(1, 4)} secondary={!!(live.live && live.itemFor(current.pro.id))} />
          </div>
        </div>
      )}
    </div>
  );
}

function ProDiscover() {
  const { state, dispatch, pro, go } = useSession();
  const me = pro!;
  const [filters, setFilters] = useState<Filters>(NONE);
  const [sent, setSent] = useState<string | null>(null);
  const { leaving, act } = useLeave(async (kind) => {
    const s = current?.student; if (!s) return;
    if (kind === "pass") await dispatch({ t: "pass", targetId: s.id });
    else { const r = await dispatch({ t: "connect", targetId: s.id, rankMethod: live.method, rankPosition: live.positionOf(s.id) }); if (r.ok && !r.mutual) setSent(s.firstName); }
  });

  const candidates = useMemo(() => state.students.filter((s) => state.eligible.includes(s.id)), [state.students, state.eligible]);
  const base = useMemo(() => providerFor(state.mode).rankForProfessional(me, candidates, []).filter(({ student: s }) =>
    (!filters.language || s.languages.includes(filters.language)) &&
    (!filters.interest || s.interests.includes(filters.interest)) &&
    (!filters.background || s.backgroundField === filters.background)), [me, candidates, state.mode, filters]);
  const { t } = useI18n();
  const live = useLiveRank(base, (x) => x.student.id, me.id, me, JSON.stringify(filters), state.mode === "baseline" ? t("label.baseline") : t("label.enhanced"), state.mode === "baseline" ? "baseline" : "enhanced");
  const queue = live.view;

  const current = queue[0];
  useEffect(() => { if (current) void dispatch({ t: "viewed", targetId: current.student.id }); }, [current?.student.id, state.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(null), 4500); return () => clearTimeout(t); }, [sent]);

  const filtered = Object.values(filters).some(Boolean);
  const set = (k: keyof Filters) => (v: string) => setFilters({ ...filters, [k]: v });
  const atCap = state.eligible.length === 0 && usedThisMonth(state.matches, me.id) >= me.monthlyCapacity;
  return (
    <div>
      <Greeting name={me.firstName} sub={tx("Students who might benefit from a conversation with you.")} />
      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label={tx("Filters")}>
        <button onClick={() => setFilters(NONE)} aria-pressed={!filtered} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${!filtered ? "bg-lavender text-white" : "border border-line bg-white hover:border-lavender-soft"}`}>{tx("For you")}</button>
        <FilterMenu label={tx("Interests")} value={filters.interest} options={INTERESTS.map((i) => ({ value: i, label: tx(i) }))} onChange={set("interest")} />
        <FilterMenu label={tx("Language")} value={filters.language} options={LANGUAGES.map((i) => ({ value: i, label: tx(i) }))} onChange={set("language")} />
        <FilterMenu label={tx("Background")} value={filters.background} options={BACKGROUND_FIELDS.map((i) => ({ value: i, label: tx(i) }))} onChange={set("background")} />
      </div>
      {live.bar}
      {sent && <SentBanner text={`Invitation sent to ${sent}. You’ll be connected only if they accept too. It stays pending in Requests until then.`} />}
      {atCap && <p className="mb-4 rounded-tile bg-peach/60 p-4 text-sm font-semibold">{tx("You’ve reached your monthly capacity, so no new students are shown. Raise it under Availability when you’re ready to meet more people.")}</p>}
      {!current ? (
        <Empty title={filtered ? "No one matches those filters" : "No new students right now"} text={filtered ? "Try clearing a filter to see more students." : "New students join all the time. Check Requests to see who has already asked to meet you."}>
          {filtered ? <button className="btn-primary" onClick={() => setFilters(NONE)}>{tx("Clear filters")}</button> : <button className="btn-primary" onClick={() => go("requests")}>{tx("Go to Requests")}</button>}
        </Empty>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <StudentCard key={current.student.id} student={current.student} leaving={leaving} disabled={!!leaving} saved={state.saved.includes(current.student.id)}
            onPass={() => act("pass")} onConnect={() => act("connect")} onSave={() => dispatch({ t: "save", targetId: current.student.id })} />
          <div className="space-y-4">
            {live.live && live.itemFor(current.student.id) && <LiveInsight item={live.itemFor(current.student.id)!} total={live.live.order.length} cached={live.live.label === "cached_ai"} />}
            <WhyPanelPro current={current} pro={me} mode={state.mode} next={queue.slice(1, 4)} secondary={!!(live.live && live.itemFor(current.student.id))} />
          </div>
        </div>
      )}
    </div>
  );
}
