import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, BarChart3, Briefcase, Check, Compass, Cpu, Globe, Handshake, Landmark, Layers, Lightbulb, Megaphone, MessagesSquare, PieChart, Route, Users } from "lucide-react";
import { PhotoSlot } from "../components/Avatar";
import { LanguagePrefs } from "../components/LanguagePrefs";
import { Logo } from "../components/Shell";
import { GOALS, INTERESTS } from "../data/seed";
import { useStore } from "../state/store";
import { HeroFallback } from "./Landing";

const GOAL_META: Record<string, { icon: ReactNode; sub: string }> = {
  "Explore career paths": { icon: <Compass size={20} />, sub: "Discover what’s possible." },
  "Understand the U.S. job market": { icon: <Briefcase size={20} />, sub: "Learn how things work here." },
  "Learn about an industry": { icon: <Lightbulb size={20} />, sub: "Get an insider’s perspective." },
  "Improve professional communication": { icon: <MessagesSquare size={20} />, sub: "Feel more confident." },
  "Build meaningful connections": { icon: <Users size={20} />, sub: "Grow your professional circle." },
  "Explore career transitions": { icon: <Route size={20} />, sub: "Find your next direction." },
};
const INTEREST_ICON: Record<string, ReactNode> = {
  "Data Analytics": <BarChart3 size={18} />, "Business Intelligence": <PieChart size={18} />, Finance: <Landmark size={18} />, Technology: <Cpu size={18} />,
  Marketing: <Megaphone size={18} />, Consulting: <Handshake size={18} />, "Product Management": <Layers size={18} />, "Other industries": <Globe size={18} />,
};

function Card({ on, onClick, icon, title, sub }: { on: boolean; onClick: () => void; icon: ReactNode; title: string; sub?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`relative flex flex-col items-start gap-3 rounded-tile border p-4 text-left transition ${on ? "border-lavender bg-lavender-soft/50" : "border-line bg-white hover:border-lavender-soft"}`}>
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-lavender-soft text-lavender">{icon}</span>
      <span><span className="block text-[15px] font-bold leading-snug">{title}</span>{sub && <span className="mt-0.5 block text-sm text-muted">{sub}</span>}</span>
      {on && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-lavender text-white"><Check size={14} aria-hidden /></span>}
    </button>
  );
}

export default function Onboarding() {
  const { me, dispatch, go } = useStore();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    firstName: me.firstName, university: me.university, fieldOfStudy: me.fieldOfStudy, background: me.background, goals: me.goals, interests: me.interests,
    languages: me.languages, preferredLanguage: me.preferredLanguage, preferSameLanguage: me.preferSameLanguage, wantsToLearn: me.wantsToLearn,
  });
  const tog = (k: "goals" | "interests", v: string) => setF((p) => ({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] }));
  const finish = () => { dispatch({ t: "onboard", patch: f }); go("discover"); };
  const titles = ["Let’s get to know you.", "What brings you here?", "What are you curious about?", "Connect in your comfort zone."];
  const subs = ["A little about you goes a long way.", "Choose what matters most to you.", "Pick the areas you’d like to explore.", "Great conversations start with feeling understood."];

  return (
    <main className="flex min-h-screen flex-col bg-white lg:flex-row">
      <aside className="relative flex flex-col bg-midnight p-6 text-white lg:min-h-screen lg:w-[42%] lg:p-12">
        <Logo light size="text-3xl" />
        <div className="hidden flex-1 flex-col justify-center lg:flex">
          <h2 className="text-5xl font-extrabold leading-[1.08] tracking-tight">Great careers begin with good conversations.</h2>
          <p className="mt-4 text-lg text-white/75">Let’s find people who understand your journey.</p>
          <PhotoSlot src="/hero-onboarding.jpg" alt="Two people having a coffee chat" className="mt-8 aspect-[4/3] max-h-[340px] w-full rounded-card"><HeroFallback compact /></PhotoSlot>
        </div>
        <p className="mt-6 hidden text-sm font-semibold text-peach lg:block">Less pressure. More connection.</p>
      </aside>

      <section className="flex flex-1 flex-col px-6 py-8 lg:px-16 lg:py-10">
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
          {step < 4 ? (
            <>
              <div className="flex items-center justify-between text-sm"><span className="font-bold uppercase tracking-wider text-muted">Step {step + 1} of 4</span><button className="font-semibold text-lavender underline-offset-2 hover:underline" onClick={finish}>Skip</button></div>
              <ol className="mt-3 flex gap-2" aria-label="Progress">{[0, 1, 2, 3].map((i) => <li key={i} aria-current={i === step ? "step" : undefined} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-lavender" : "bg-lavender-soft"}`} />)}</ol>
              <div className="flex flex-1 flex-col justify-center py-8">
                <h1 className="text-4xl font-extrabold tracking-tight">{titles[step]}</h1>
                <p className="mt-2 text-base text-muted">{subs[step]}</p>
                <div className="mt-7">
                  {step === 0 && (
                    <div className="space-y-4">
                      <label className="block text-sm font-semibold">First name<input className="field mt-1.5" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></label>
                      <label className="block text-sm font-semibold">University<input className="field mt-1.5" value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })} /></label>
                      <label className="block text-sm font-semibold">Field of study<input className="field mt-1.5" value={f.fieldOfStudy} onChange={(e) => setF({ ...f, fieldOfStudy: e.target.value })} /></label>
                      <label className="block text-sm font-semibold">Professional background<input className="field mt-1.5" value={f.background} onChange={(e) => setF({ ...f, background: e.target.value })} /></label>
                    </div>
                  )}
                  {step === 1 && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">{GOALS.map((g) => <Card key={g} on={f.goals.includes(g)} onClick={() => tog("goals", g)} icon={GOAL_META[g].icon} title={g} sub={GOAL_META[g].sub} />)}</div>
                      <p className="mt-3 text-sm text-muted" aria-live="polite">{f.goals.length} {f.goals.length === 1 ? "goal" : "goals"} selected</p>
                    </>
                  )}
                  {step === 2 && <div className="grid grid-cols-2 gap-3">{INTERESTS.map((g) => <Card key={g} on={f.interests.includes(g)} onClick={() => tog("interests", g)} icon={INTEREST_ICON[g]} title={g} />)}</div>}
                  {step === 3 && <LanguagePrefs value={f} onChange={(p) => setF({ ...f, ...p })} />}
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-5">
                <button className="btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={16} aria-hidden />Back</button>
                <button className="btn-primary !px-8" onClick={() => setStep(step + 1)}>Continue <ArrowRight size={16} aria-hidden /></button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <span className="grid h-20 w-20 place-items-center rounded-full bg-sage text-sage-dark"><Check size={38} aria-hidden /></span>
              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-lavender">Your next connection is waiting.</h1>
              <p className="mt-3 max-w-md text-base text-muted">You choose who to reach out to, and they choose too. No pressure, just good conversations.</p>
              <ul className="mt-6 flex flex-wrap justify-center gap-2"><li className="chip">{f.goals.length} goals</li><li className="chip">{f.interests.length} interests</li><li className="chip">{f.preferredLanguage ? `First chat in ${f.preferredLanguage}` : "No language preference"}</li></ul>
              <button className="btn-primary mt-8 !px-10 !py-4 text-lg" onClick={finish}>Find your people <ArrowRight size={18} aria-hidden /></button>
              <button className="mt-4 text-sm font-semibold text-muted" onClick={() => setStep(3)}>Back</button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
