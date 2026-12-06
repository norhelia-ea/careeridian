import { ArrowRight, Coffee, Handshake, Info, Sparkles } from "lucide-react";
import { Avatar, PhotoSlot } from "../components/Avatar";
import { Logo } from "../components/Shell";

// Decorative only: the six synthetic demo faces shown when no hero photo exists. Not read from the database.
const FACES = [
  { id: "p-sarah", name: "Sarah Thompson", color: "#6850C9" }, { id: "p-carolina", name: "Carolina Reyes", color: "#B45F7A" }, { id: "p-david", name: "David Chen", color: "#4A5A86" },
  { id: "p-lucia", name: "Lucia Fernandez", color: "#3B6B5A" }, { id: "p-rahul", name: "Rahul Mehta", color: "#8A5A36" }, { id: "p-andres", name: "Andres Morales", color: "#29223E" },
];

export function HeroFallback({ compact = false }: { compact?: boolean }) {
  return (
    <div className="grid h-full w-full place-items-center bg-gradient-to-br from-[#3A3060] to-[#241D3A] p-8">
      <div className={`grid grid-cols-3 ${compact ? "gap-4" : "gap-x-6 gap-y-8"}`}>
        {FACES.map((p, i) => (
          <div key={p.id} className={`text-center ${!compact && i % 2 ? "translate-y-4" : ""}`}>
            <Avatar id={p.id} style={{ top: p.color }} name={p.name} className={`rounded-full ring-4 ring-white/10 ${compact ? "h-20 w-20" : "h-24 w-24 sm:h-28 sm:w-28"}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

const BENEFITS = [
  { i: Handshake, t: "Mutual interest", d: "Both sides choose to connect. No cold messages, no pressure." },
  { i: Coffee, t: "Meaningful conversations", d: "Short, focused coffee chats with ideas for what to talk about." },
  { i: Sparkles, t: "Personalized discovery", d: "Find people aligned with your goals, interests and preferred language." },
];

export default function Landing() {
  return (
    <main className="min-h-screen bg-canvas">
      <div className="bg-midnight text-white">
        <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 lg:px-10">
          <Logo light size="lg" />
          <a className="btn-ghost !border-white/25 !bg-transparent !text-white hover:!bg-white/10" href="#/identities">Use a demo identity</a>
        </header>
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-6 pb-16 pt-6 lg:grid-cols-[1fr_1.05fr] lg:px-10 lg:pb-20">
          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-lavender-soft">Professional connections without borders.</p>
            <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight lg:text-6xl">Your career starts with a connection, <span className="text-[#BDA9F5]">not a cold message.</span></h1>
            <p className="mt-6 max-w-xl text-xl text-white/80">Careeridian connects international students with professionals who can help them understand and navigate the U.S. job market, through 20-minute coffee chats you both agree to.</p>
            <div className="mt-9 flex flex-wrap items-center gap-5">
              <a href="#/register" className="btn-primary !px-8 !py-4 text-lg">Create your profile <ArrowRight size={20} aria-hidden /></a>
              <p className="text-base font-semibold text-peach">Less pressure. More connection.</p>
            </div>
          </div>
          <PhotoSlot src="/hero-landing.jpg" alt="Students and professionals having a coffee chat" className="aspect-[4/3] rounded-card shadow-soft"><HeroFallback /></PhotoSlot>
        </section>
      </div>
      <section className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
        <div className="grid gap-5 md:grid-cols-3">
          {BENEFITS.map(({ i: I, t, d }) => (
            <div key={t} className="card"><span className="grid h-11 w-11 place-items-center rounded-tile bg-lavender-soft text-lavender"><I size={22} aria-hidden /></span><h2 className="mt-4 text-xl font-extrabold">{t}</h2><p className="mt-1 text-muted">{d}</p></div>
          ))}
        </div>
        <p className="mx-auto mt-8 flex max-w-3xl items-start gap-2.5 rounded-tile border border-line bg-white p-4 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0 text-lavender" aria-hidden /><span><strong className="text-midnight">Local prototype.</strong> Accounts are local demo identities stored in a SQLite file on this computer. They have no passwords and are not secure authentication. The built-in professionals and students are synthetic. Recommendations are rule-based; no AI model is connected.</span></p>
      </section>
    </main>
  );
}
