import { useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { INTERESTS, LANGUAGES, ME_ID } from "../data/seed";
import { rank } from "../lib/matching";
import { useStore } from "../state/store";
import { ProfileCard } from "../components/ProfileCard";
import { WhyPanel } from "../components/WhyPanel";
import { Empty } from "../components/Shell";
import { FilterMenu } from "../components/FilterMenu";

interface Filters { industry: string; language: string; interest: string; availability: string; price: string }
const NONE: Filters = { industry: "", language: "", interest: "", availability: "", price: "" };

export default function Discover() {
  const { state, dispatch, me, go } = useStore();
  const [filters, setFilters] = useState<Filters>(NONE);
  const [sent, setSent] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<"pass" | "connect" | null>(null);
  const act = (kind: "pass" | "connect", pro: { id: string; firstName: string }) => {
    if (leaving) return;
    setLeaving(kind);
    setTimeout(() => {
      if (kind === "pass") dispatch({ t: "pass", proId: pro.id });
      else { dispatch({ t: "connect", proId: pro.id }); setSent(pro.firstName); }
      setLeaving(null);
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250);
  };

  const excluded = useMemo(() => [
    ...state.passedByStudent,
    ...state.requests.filter((r) => r.studentId === ME_ID).map((r) => r.proId),
  ], [state.passedByStudent, state.requests]);

  const industries = useMemo(() => Array.from(new Set(state.pros.map((p) => p.industry))).sort(), [state.pros]);

  const queue = useMemo(() => {
    const ranked = rank(me, state.pros, state.mode, excluded);
    return ranked.filter(({ pro }) =>
      (!filters.industry || pro.industry === filters.industry) &&
      (!filters.language || pro.languages.includes(filters.language)) &&
      (!filters.interest || pro.interests.includes(filters.interest)) &&
      (!filters.availability || (filters.availability === "weekdays" && pro.availabilityDays.some((d) => d >= 1 && d <= 5))) &&
      (!filters.price || (filters.price === "free" ? pro.price === 0 : pro.price > 0)));
  }, [me, state.pros, state.mode, excluded, filters]);

  const current = queue[0];
  useEffect(() => { if (current) dispatch({ t: "viewed", proId: current.pro.id }); }, [current?.pro.id, state.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(null), 4500); return () => clearTimeout(t); }, [sent]);

  const filtered = Object.values(filters).some(Boolean);
  const set = (k: keyof Filters) => (v: string) => setFilters({ ...filters, [k]: v });
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";

  return (
    <div>
      <header className="mb-4">
        <h1 className="text-3xl font-extrabold tracking-tight lg:text-4xl">{greet}, {me.firstName}.</h1>
        <p className="mt-1 text-base text-muted">Your next great conversation could be right here.</p>
      </header>

      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        <button onClick={() => setFilters(NONE)} aria-pressed={!filtered} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${!filtered ? "bg-lavender text-white" : "border border-line bg-white hover:border-lavender-soft"}`}>For you</button>
        <FilterMenu label="Industry" value={filters.industry} options={industries.map((i) => ({ value: i, label: i }))} onChange={set("industry")} />
        <FilterMenu label="Language" value={filters.language} options={LANGUAGES.map((i) => ({ value: i, label: i }))} onChange={set("language")} />
        <FilterMenu label="Interests" value={filters.interest} options={INTERESTS.map((i) => ({ value: i, label: i }))} onChange={set("interest")} />
        <FilterMenu label="Availability" value={filters.availability} options={[{ value: "weekdays", label: "Has weekday slots" }]} onChange={set("availability")} />
        <FilterMenu label="Free or paid" value={filters.price} options={[{ value: "free", label: "Free" }, { value: "paid", label: "Paid" }]} onChange={set("price")} />
      </div>

      {sent && (
        <div role="status" className="pop mb-4 flex items-start gap-3 rounded-tile border border-sage-dark/20 bg-sage px-5 py-3">
          <CheckCircle2 className="mt-0.5 shrink-0 text-sage-dark" size={20} aria-hidden />
          <p className="text-sm"><strong>Request sent to {sent}.</strong> You’ll see a match only if they accept too. Until then it stays pending in My Matches.</p>
        </div>
      )}

      {!current ? (
        <Empty title={filtered ? "No one matches those filters" : "You’ve met everyone for now"} text={filtered ? "Try clearing a filter to see more people." : "New professionals join all the time. Check My Matches to see where your requests stand."}>
          {filtered ? <button className="btn-primary" onClick={() => setFilters(NONE)}>Clear filters</button> : <button className="btn-primary" onClick={() => go("matches")}>Go to My Matches</button>}
        </Empty>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <ProfileCard
            key={current.pro.id}
            pro={current.pro}
            leaving={leaving}
            disabled={!!leaving}
            saved={state.saved.includes(current.pro.id)}
            onPass={() => act("pass", current.pro)}
            onConnect={() => act("connect", current.pro)}
            onSave={() => dispatch({ t: "save", proId: current.pro.id })}
          />
          <WhyPanel current={current} student={me} mode={state.mode} next={queue.slice(1, 4)} />
        </div>
      )}
    </div>
  );
}
