import { ArrowLeft, Info, Search, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { LangSwitch, Logo } from "../components/Shell";
import { useI18n, tx } from "../lib/i18n";
import { useStore } from "../state/store";
import type { Identity } from "../types";

function Top({ right }: { right?: React.ReactNode }) {
  const { lang, setLang } = useI18n();
  return <div className="flex items-center justify-between gap-3"><a href="#/" aria-label={tx("Careeridian home")}><Logo size="lg" /></a><div className="flex items-center gap-3">{right}<LangSwitch lang={lang} setLang={setLang} /></div></div>;
}

/** Returning-user access. Never lists registered people: it offers (1) profiles THIS browser already opened and (2) an exact-name lookup. */
export function SignIn() {
  const { signIn, go, known, forgetKnown } = useStore();
  const { t } = useI18n();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [res, setRes] = useState<{ id: string; role: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = async (id: string) => { await signIn(id); go(""); };
  const find = async (e: React.FormEvent) => {
    e.preventDefault(); if (!first.trim()) return;
    setBusy(true); setErr(null);
    try {
      const { matches } = await api.signinLookup(first.trim(), last.trim());
      setRes(matches);
      if (matches.length === 1) await open(matches[0].id);
    } catch (x) { setErr(x instanceof Error ? x.message : "Error"); } finally { setBusy(false); }
  };
  return (
    <main className="min-h-screen bg-canvas px-6 py-8">
      <div className="mx-auto max-w-2xl">
        <Top right={<a href="#/register" className="text-sm font-semibold text-lavender hover:underline">{t("land.create")}</a>} />
        <a href="#/" className="mt-8 inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft size={14} aria-hidden />{t("common.back")}</a>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight">{t("si.title")}</h1>
        <p className="mt-2 text-lg text-muted">{t("si.sub")}</p>

        {known.length > 0 && (
          <section className="mt-8" aria-label={t("si.device")}>
            <h2 className="text-lg font-extrabold">{t("si.device")}</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {known.map((k) => (
                <li key={k.id} className="card flex items-center gap-3 !p-3">
                  <button onClick={() => open(k.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" data-testid="known-profile">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lavender-soft text-lavender"><UserRound size={18} aria-hidden /></span>
                    <span className="min-w-0"><span className="block truncate font-bold">{k.name}</span><span className="block text-xs text-muted">{k.role === "student" ? t("common.student") : t("common.professional")}</span></span>
                  </button>
                  <button onClick={() => forgetKnown(k.id)} aria-label={`${t("si.forget")}: ${k.name}`} title={t("si.forget")} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-cloud"><X size={14} /></button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8 card" aria-label={t("si.findT")}>
          <h2 className="text-lg font-extrabold">{t("si.findT")}</h2>
          <form onSubmit={find} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">{t("si.first")}<input className="field mt-1.5" value={first} onChange={(e) => { setFirst(e.target.value); setRes(null); }} autoComplete="given-name" maxLength={60} required /></label>
            <label className="block text-sm font-semibold">{t("si.last")}<span className="ml-2 text-xs font-medium text-muted">{t("si.lastHint")}</span><input className="field mt-1.5" value={last} onChange={(e) => { setLast(e.target.value); setRes(null); }} autoComplete="family-name" maxLength={60} /></label>
            <div className="sm:col-span-2"><button className="btn-primary" disabled={busy || !first.trim()}><Search size={16} aria-hidden />{t("si.find")}</button></div>
          </form>
          {err && <p role="alert" className="mt-4 rounded-tile bg-peach/60 p-3 text-sm font-semibold">{err}</p>}
          {res && res.length === 0 && <p role="status" className="mt-4 rounded-tile bg-cloud p-3 text-sm">{t("si.none")}</p>}
          {res && res.length > 1 && (
            <div className="mt-4"><p className="text-sm font-semibold">{t("si.pick")}</p>
              <ul className="mt-2 space-y-2">{res.map((m) => <li key={m.id}><button onClick={() => open(m.id)} className="btn-ghost w-full justify-between"><span>{m.name} · {m.role === "student" ? t("common.student") : t("common.professional")}</span><span className="text-xs text-muted">{t("si.open")}</span></button></li>)}</ul>
            </div>
          )}
        </section>
        <p className="mt-6 flex items-start gap-2.5 rounded-tile border border-line bg-white p-4 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0 text-lavender" aria-hidden /><span>{t("si.warn")}</span></p>
        <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold"><a href="#/register" className="text-lavender hover:underline">{t("si.create")}</a><a href="#/identities" className="text-muted hover:underline">{t("si.demoLink")}</a></p>
      </div>
    </main>
  );
}

/** Demo entry: ONLY the built-in synthetic people. Registered (real) profiles are never listed here. */
export function IdentityPicker() {
  const { signIn, go } = useStore();
  const { t } = useI18n();
  const [ids, setIds] = useState<Identity[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.identities().then((l) => setIds(l.filter((i) => i.synthetic))).catch((e) => setErr(e.message)); }, []);
  const pick = async (id: string) => { await signIn(id); go(""); };
  const group = (title: string, list: Identity[]) => (
    <section className="mt-8" aria-label={title}>
      <h2 className="text-lg font-extrabold">{title}</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {list.map((i) => (
          <li key={i.id}><button onClick={() => pick(i.id)} className="card flex w-full items-center gap-3 !p-3 text-left transition hover:border-lavender">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-lavender-soft text-lavender"><UserRound size={18} aria-hidden /></span>
            <span className="min-w-0"><span className="block font-bold">{i.name}</span><span className="block text-xs text-muted">{i.role === "student" ? t("common.student") : t("common.professional")}</span></span>
          </button></li>
        ))}
      </ul>
    </section>
  );
  return (
    <main className="min-h-screen bg-canvas px-6 py-8">
      <div className="mx-auto max-w-3xl">
        <Top right={<a href="#/signin" className="text-sm font-semibold text-lavender hover:underline">{t("land.signIn")}</a>} />
        <a href="#/" className="mt-8 inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft size={14} aria-hidden />{t("common.back")}</a>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight">{t("demo.title")}</h1>
        <p className="mt-2 flex items-start gap-2 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0 text-lavender" aria-hidden />{t("demo.sub")}</p>
        {err && <p role="alert" className="mt-6 rounded-tile bg-peach/60 p-4 text-sm font-semibold">{err}</p>}
        {ids && (<>{group(t("demo.students"), ids.filter((i) => i.role === "student"))}{group(t("demo.pros"), ids.filter((i) => i.role === "professional"))}</>)}
      </div>
    </main>
  );
}
