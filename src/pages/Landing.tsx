import { ArrowRight, Briefcase, Coffee, GraduationCap, Handshake, Info, Sparkles } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { LangSwitch, Logo } from "../components/Shell";
import { useI18n, tx } from "../lib/i18n";

// Decorative only: six SYNTHETIC demo portraits (never registered users' photos, never read from the database).
// x/y are percentages of the composition box; `size` is the portrait's share of its width. Lines connect a student-side and a professional-side portrait.
const FACES = [
  { id: "p-lucia", name: "Lucia Fernandez", color: "#3B6B5A", x: 16, y: 22, size: 25 },
  { id: "p-sarah", name: "Sarah Thompson", color: "#6850C9", x: 50, y: 12, size: 29 },
  { id: "p-david", name: "David Chen", color: "#4A5A86", x: 84, y: 28, size: 25 },
  { id: "p-andres", name: "Andres Morales", color: "#29223E", x: 24, y: 72, size: 28 },
  { id: "p-carolina", name: "Carolina Reyes", color: "#B45F7A", x: 56, y: 58, size: 24 },
  { id: "p-rahul", name: "Rahul Mehta", color: "#8A5A36", x: 86, y: 78, size: 26 },
];
const LINKS: [number, number][] = [[0, 1], [1, 2], [0, 3], [1, 4], [2, 5], [3, 4], [4, 5], [1, 5]];

export function PortraitComposition() {
  const { t } = useI18n();
  return (
    <figure className="relative mx-auto aspect-[5/4] w-full max-w-[560px] rounded-card bg-gradient-to-br from-[#3A3060] to-[#241D3A] shadow-soft" aria-label={t("land.portraits")}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {LINKS.map(([a, b], i) => <line key={i} x1={FACES[a].x} y1={FACES[a].y} x2={FACES[b].x} y2={FACES[b].y} stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" strokeDasharray="1.2 1.2" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 1.25 }} />)}
      </svg>
      {FACES.map((f) => (
        <span key={f.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${f.x}%`, top: `${f.y}%`, width: `${f.size * 0.8}%`, aspectRatio: "1" }}>
          <Avatar id={f.id} style={{ top: f.color }} name={f.name} className="h-full w-full rounded-full ring-4 ring-white/15" />
        </span>
      ))}
      <figcaption className="sr-only">{t("land.portraits")}</figcaption>
    </figure>
  );
}

export default function Landing() {
  const { t, lang, setLang } = useI18n();
  const pillars = [
    { i: Handshake, t: t("land.p1t"), d: t("land.p1d") },
    { i: Coffee, t: t("land.p2t"), d: t("land.p2d") },
    { i: Sparkles, t: t("land.p3t"), d: t("land.p3d") },
  ];
  return (
    <main className="min-h-screen bg-canvas">
      <div className="bg-midnight text-white">
        <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-5 lg:px-10">
          <Logo light size="lg" />
          <nav className="flex flex-wrap items-center gap-2 sm:gap-3" aria-label={tx("Account")}>
            <LangSwitch lang={lang} setLang={setLang} dark />
            <a href="#/identities" className="hidden px-2 text-sm font-semibold text-white/70 underline-offset-4 hover:text-white hover:underline md:inline" data-testid="nav-demo">{t("land.demo")}</a>
            <a href="#/signin" className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10" data-testid="nav-signin">{t("land.signIn")}</a>
            <a href="#/register" className="btn-primary !px-5 !py-2.5 text-sm" data-testid="nav-create">{t("land.create")}</a>
          </nav>
        </header>
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-14 pt-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:px-10 lg:pb-20">
          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-lavender-soft">{t("land.tagline")}</p>
            <h1 className="text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-6xl">{t("land.h1a")}<span className="text-[#BDA9F5]">{t("land.h1b")}</span></h1>
            <p className="mt-6 max-w-xl text-lg text-white/80 sm:text-xl">{t("land.sub")}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <a href="#/register" className="btn-primary !px-8 !py-4 text-lg">{t("land.create")} <ArrowRight size={20} aria-hidden /></a>
              <p className="text-base font-semibold text-peach">{t("land.lessPressure")}</p>
            </div>
            <p className="mt-5 flex max-w-xl items-start gap-2 text-xs text-white/60" data-testid="proto-notice"><Info size={14} className="mt-0.5 shrink-0" aria-hidden /><span>{t("proto.notice")}</span></p>
            <a href="#/identities" className="mt-6 inline-block text-sm font-semibold text-white/70 underline underline-offset-4 hover:text-white md:hidden">{t("land.demo")}</a>
          </div>
          <PortraitComposition />
        </section>
      </div>

      <section className="mx-auto max-w-7xl px-5 py-12 lg:px-10" aria-label={tx("Who Careeridian is for")}>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="card flex flex-col" data-testid="value-students">
            <span className="grid h-12 w-12 place-items-center rounded-tile bg-lavender-soft text-lavender"><GraduationCap size={26} aria-hidden /></span>
            <p className="mt-4 text-xs font-bold uppercase tracking-wider text-muted">{t("land.forStudents")}</p>
            <h2 className="mt-1 text-2xl font-extrabold">{t("land.studentsT")}</h2>
            <p className="mt-2 text-muted">{t("land.studentsD")}</p>
            <a href="#/register/student" className="btn-primary mt-6 self-start">{t("land.ctaStudent")} <ArrowRight size={16} aria-hidden /></a>
          </div>
          <div className="card flex flex-col" data-testid="value-pros">
            <span className="grid h-12 w-12 place-items-center rounded-tile bg-sage text-sage-dark"><Briefcase size={26} aria-hidden /></span>
            <p className="mt-4 text-xs font-bold uppercase tracking-wider text-muted">{t("land.forPros")}</p>
            <h2 className="mt-1 text-2xl font-extrabold">{t("land.prosT")}</h2>
            <p className="mt-2 text-muted">{t("land.prosD")}</p>
            <a href="#/register/professional" className="btn-primary mt-6 self-start">{t("land.ctaPro")} <ArrowRight size={16} aria-hidden /></a>
          </div>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {pillars.map(({ i: I, t: title, d }) => (
            <div key={title} className="card"><span className="grid h-11 w-11 place-items-center rounded-tile bg-lavender-soft text-lavender"><I size={22} aria-hidden /></span><h2 className="mt-4 text-xl font-extrabold">{title}</h2><p className="mt-1 text-muted">{d}</p></div>
          ))}
        </div>
        <p className="mx-auto mt-8 flex max-w-3xl items-start gap-2.5 rounded-tile border border-line bg-white p-4 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0 text-lavender" aria-hidden /><span>{t("land.disclosure")}</span></p>
      </section>
    </main>
  );
}
