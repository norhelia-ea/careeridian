import { ArrowLeft, GraduationCap, Info, Briefcase, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { Logo } from "../components/Shell";
import { useStore } from "../state/store";
import type { Identity } from "../types";

export function RoleChoice() {
  return (
    <main className="min-h-screen bg-canvas px-6 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between"><a href="#/" aria-label="Careeridian home"><Logo size="lg" /></a><a href="#/identities" className="text-sm font-semibold text-lavender hover:underline">Use an existing demo identity</a></div>
        <h1 className="mt-12 text-4xl font-extrabold tracking-tight">Create your Careeridian profile</h1>
        <p className="mt-2 text-lg text-muted">How will you use Careeridian?</p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <a href="#/register/student" className="card group block transition hover:-translate-y-0.5 hover:border-lavender">
            <span className="grid h-12 w-12 place-items-center rounded-tile bg-lavender-soft text-lavender"><GraduationCap size={26} aria-hidden /></span>
            <h2 className="mt-4 text-2xl font-extrabold">I’m a student</h2>
            <p className="mt-1 text-muted">Meet professionals who are open to a short coffee chat about their path.</p>
            <span className="btn-primary mt-5 inline-flex">Continue as a student</span>
          </a>
          <a href="#/register/professional" className="card group block transition hover:-translate-y-0.5 hover:border-lavender">
            <span className="grid h-12 w-12 place-items-center rounded-tile bg-sage text-sage-dark"><Briefcase size={26} aria-hidden /></span>
            <h2 className="mt-4 text-2xl font-extrabold">I’m a professional</h2>
            <p className="mt-1 text-muted">Offer a few conversations a month to students, on your terms.</p>
            <span className="btn-primary mt-5 inline-flex">Continue as a professional</span>
          </a>
        </div>
        <p className="mt-8 flex items-start gap-2.5 rounded-tile border border-line bg-white p-4 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0 text-lavender" aria-hidden /><span><strong className="text-midnight">This creates a real record in the local database,</strong> not a copy of a demo profile. There are no passwords: your profile is kept as a local demo identity on this computer, which is not secure authentication.</span></p>
      </div>
    </main>
  );
}

/** Lists existing demo identities. Registered ones and synthetic seed people are clearly separated. */
export function IdentityPicker() {
  const { signIn, go } = useStore();
  const [ids, setIds] = useState<Identity[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.identities().then(setIds).catch((e) => setErr(e.message)); }, []);
  const pick = async (id: string) => { await signIn(id); go(""); };
  const group = (title: string, note: string, list: Identity[]) => (
    <section className="mt-8" aria-label={title}>
      <h2 className="text-lg font-extrabold">{title}</h2><p className="text-sm text-muted">{note}</p>
      {list.length === 0 ? <p className="mt-3 text-sm text-muted">None yet.</p> : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {list.map((i) => (
            <li key={i.id}><button onClick={() => pick(i.id)} className="card flex w-full items-center gap-3 !p-3 text-left transition hover:border-lavender">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-lavender-soft text-lavender"><UserRound size={18} aria-hidden /></span>
              <span className="min-w-0"><span className="block font-bold">{i.name}</span><span className="block text-xs capitalize text-muted">{i.role} · {i.id}</span></span>
            </button></li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <main className="min-h-screen bg-canvas px-6 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between"><a href="#/" aria-label="Careeridian home"><Logo size="lg" /></a><a href="#/register" className="text-sm font-semibold text-lavender hover:underline">Create a new profile</a></div>
        <a href="#/" className="mt-8 inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft size={14} aria-hidden />Back</a>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Switch demo identity</h1>
        <p className="mt-2 flex items-start gap-2 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0 text-lavender" aria-hidden />This only picks which local profile you are acting as. It is not a login: there are no passwords and no security.</p>
        {err && <p role="alert" className="mt-6 rounded-tile bg-peach/60 p-4 text-sm font-semibold">{err}</p>}
        {ids && (<>
          {group("Registered on this computer", "Real records created through registration.", ids.filter((i) => !i.synthetic))}
          {group("Synthetic demo people", "Built-in fictional profiles used to populate the prototype. None of them exist.", ids.filter((i) => i.synthetic))}
        </>)}
      </div>
    </main>
  );
}
