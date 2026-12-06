import { ArrowRight, Coffee, Handshake, Info, Sparkles } from "lucide-react";
import { Avatar, PhotoSlot } from "../components/Avatar";
import { Logo } from "../components/Shell";
import { PROFESSIONALS } from "../data/seed";
import { useStore } from "../state/store";

export function HeroFallback({ compact = false }: { compact?: boolean }) {
  const ps = PROFESSIONALS.slice(0, 6);
  return (
    <div className="grid h-full w-full place-items-center bg-gradient-to-br from-[#3A3060] to-[#241D3A] p-8">
      <div className={`grid grid-cols-3 ${compact ? "gap-4" : "gap-x-6 gap-y-8"}`}>
        {ps.map((p, i) => (
          <div key={p.id} className={`text-center ${!compact && i % 2 ? "translate-y-4" : ""}`}>
            <Avatar style={p.avatar} name={`${p.firstName} ${p.lastName}`} photo={`/portraits/${p.firstName.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()}.jpg`} className={`rounded-full ring-4 ring-white/10 ${compact ? "h-20 w-20" : "h-24 w-24 sm:h-28 sm:w-28"}`} />
            {!compact && <p className="mt-2 text-xs font-semibold text-white/70">{p.firstName}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

const BENEFITS = [
  { i: Handshake, t: "Mutual interest", d: "Both sides choose to connect. No cold messages, no pressure." },
  { i: Coffee, t: "Meaningful conversations", d: "Short, focused coffee chats with ideas for what to talk about." },
  { i: Sparkles, t: "Personalized discovery", d: "Find people aligned with your goals and preferred language." },
];

export default function Landing() {
  const { dispatch } = useStore();
  const go = () => dispatch({ t: "start" });
  return (
    <main className="min-h-screen bg-canvas">
      <div className="bg-midnight text-white">
        <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 lg:px-10">
          <Logo light size="text-3xl" />
          <button className="btn-ghost !border-white/25 !bg-transparent !text-white hover:!bg-white/10" onClick={go}>Try the demo</button>
        </header>
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-6 pb-16 pt-6 lg:grid-cols-[1fr_1.05fr] lg:px-10 lg:pb-20">
          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-lavender-soft">Networking, reimagined.</p>
            <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight lg:text-6xl">Your career starts with a connection, <span className="text-[#BDA9F5]">not a cold message.</span></h1>
            <p className="mt-6 max-w-lg text-xl text-white/80">Meet professionals who are genuinely open to meeting you.</p>
            <div className="mt-9 flex flex-wrap items-center gap-5">
              <button onClick={go} className="btn-primary !px-8 !py-4 text-lg">Find your people <ArrowRight size={20} aria-hidden /></button>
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
        <p className="mx-auto mt-8 flex max-w-3xl items-start gap-2.5 rounded-tile border border-line bg-white p-4 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0 text-lavender" aria-hidden /><span><strong className="text-midnight">Demo prototype.</strong> All profiles, requests and bookings are synthetic. AI-enhanced recommendations are simulated locally; no live AI model is connected, and nothing here is real advice or a real person.</span></p>
      </section>
    </main>
  );
}
