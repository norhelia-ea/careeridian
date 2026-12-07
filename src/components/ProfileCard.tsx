import { Bookmark, Check, Clock, Globe2, Heart, X } from "lucide-react";
import { tx } from "../lib/i18n";
import { DAY_NAMES } from "../data/vocab";
import type { Professional, Student } from "../types";
import { Avatar } from "./Avatar";
import { OriginTag } from "./Shell";
import { similar } from "../lib/dedupe";

/** Specialties that repeat something already shown as a topic/interest chip are hidden on the card only (the data keeps both). */
const distinct = (items: string[], shown: string[]) => items.filter((x) => !shown.some((s) => similar(s, x)));

export const priceLabel = (p: Professional) => (p.price === 0 ? tx("Free") : `$${p.price}`);

interface Common { saved: boolean; onPass: () => void; onConnect: () => void; onSave: () => void; disabled?: boolean; leaving?: "pass" | "connect" | null }

export function ProfileCard({ pro, saved, onPass, onConnect, onSave, disabled, leaving }: Common & { pro: Professional }) {
  const shown = pro.canHelp.slice(0, 3);
  const specs = distinct(pro.specialties, pro.canHelp);
  return (
    <article className={`overflow-hidden rounded-card border border-line bg-white shadow-soft sm:grid sm:grid-cols-[minmax(200px,38%)_1fr] ${leaving ? `leave-${leaving}` : "pop"}`} aria-label={`Profile of ${pro.firstName} ${pro.lastName}`}>
      <div className="relative aspect-[4/5] w-full bg-cloud sm:aspect-auto sm:min-h-[360px]">
        <Avatar id={pro.id} style={pro.avatar} name={`${pro.firstName} ${pro.lastName}`} className="h-full w-full" />
        <button onClick={onSave} aria-pressed={saved} aria-label={saved ? "Remove from saved profiles" : "Save profile"}
          className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-lavender shadow-soft transition hover:scale-105">
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
        <OriginTag synthetic={pro.synthetic} className="absolute bottom-3 left-3" />
      </div>
      <div className="space-y-3 p-5">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">{pro.firstName} {pro.lastName}</h2>
          <p className="text-[15px] font-semibold">{pro.title} · {pro.industry} <span className="font-medium text-muted">· {pro.years} {tx("yrs")}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <span className="flex items-center gap-1.5 font-medium"><Globe2 size={15} className="text-lavender" aria-hidden />{pro.languages.join(" · ")}</span>
          <span className="flex items-center gap-1.5 text-muted"><Clock size={15} aria-hidden />20 min · {pro.availabilityDays.map((d) => tx(DAY_NAMES[d])).join(", ")}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${pro.price === 0 ? "bg-sage text-sage-dark" : "bg-peach text-midnight"}`}>{priceLabel(pro)}</span>
        </div>
        <ul className="flex flex-wrap gap-2" aria-label={tx("Can help with")}>
          {shown.map((c) => <li key={c} className="chip">{c}</li>)}
          {pro.canHelp.length > shown.length && <li className="chip-plain">+{pro.canHelp.length - shown.length}</li>}
        </ul>
        {specs.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label={tx("Specialties")}>{specs.slice(0, 3).map((c) => <li key={c} className="chip-plain">{c}</li>)}{specs.length > 3 && <li className="chip-plain">+{specs.length - 3}</li>}</ul>}
        {pro.bio && <p className="line-clamp-2 hidden text-sm leading-relaxed text-muted sm:block">“{pro.bio}”</p>}
        <div className="flex items-center gap-3 pt-1">
          <button onClick={onPass} disabled={disabled} aria-label={`Pass on ${pro.firstName}`} className="btn-ghost h-12 w-12 shrink-0 !p-0"><X size={20} /></button>
          <button onClick={onConnect} disabled={disabled} className="btn-primary h-12 flex-1 text-base"><Heart size={17} aria-hidden />{tx("Let’s connect")}</button>
        </div>
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><Check size={12} aria-hidden />{tx("Sends a request. You’re connected only if {name} accepts too.", { name: pro.firstName })}</p>
      </div>
    </article>
  );
}

/** The professional's view of a student. Last names are never shown for students. */
export function StudentCard({ student, saved, onPass, onConnect, onSave, disabled, leaving }: Common & { student: Student }) {
  const shown = student.interests.slice(0, 4);
  const specs = distinct(student.specialties, student.interests);
  return (
    <article className={`overflow-hidden rounded-card border border-line bg-white shadow-soft sm:grid sm:grid-cols-[minmax(200px,38%)_1fr] ${leaving ? `leave-${leaving}` : "pop"}`} aria-label={`Profile of student ${student.firstName}`}>
      <div className="relative aspect-[4/5] w-full bg-cloud sm:aspect-auto sm:min-h-[360px]">
        <Avatar id={student.id} style={student.avatar} name={student.firstName} className="h-full w-full" />
        <button onClick={onSave} aria-pressed={saved} aria-label={saved ? "Remove from saved profiles" : "Save profile"}
          className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-lavender shadow-soft transition hover:scale-105">
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
        <OriginTag synthetic={student.synthetic} className="absolute bottom-3 left-3" />
      </div>
      <div className="space-y-3 p-5">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">{student.firstName}</h2>
          <p className="text-[15px] font-semibold">{student.fieldOfStudy || tx("Student")}{student.university ? ` · ${student.university}` : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <span className="flex items-center gap-1.5 font-medium"><Globe2 size={15} className="text-lavender" aria-hidden />{student.languages.join(" · ")}</span>
          {student.availabilityDays.length > 0 && <span className="flex items-center gap-1.5 text-muted"><Clock size={15} aria-hidden />{student.availabilityDays.map((d) => tx(DAY_NAMES[d])).join(", ")}</span>}
        </div>
        <ul className="flex flex-wrap gap-2" aria-label={tx("Interests")}>{shown.map((c) => <li key={c} className="chip">{c}</li>)}</ul>
        {specs.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label={tx("Specialties")}>{specs.slice(0, 3).map((c) => <li key={c} className="chip-plain">{c}</li>)}{specs.length > 3 && <li className="chip-plain">+{specs.length - 3}</li>}</ul>}
        {student.background && <p className="line-clamp-2 text-sm leading-relaxed text-muted"><span className="font-semibold text-midnight">{tx("Experience:")}</span> {student.background}</p>}
        {student.wantsToLearn && <p className="line-clamp-2 text-sm leading-relaxed text-muted"><span className="font-semibold text-midnight">{tx("Wants to learn:")}</span> {student.wantsToLearn}</p>}
        <div className="flex items-center gap-3 pt-1">
          <button onClick={onPass} disabled={disabled} aria-label={`Pass on ${student.firstName}`} className="btn-ghost h-12 w-12 shrink-0 !p-0"><X size={20} /></button>
          <button onClick={onConnect} disabled={disabled} className="btn-primary h-12 flex-1 text-base"><Heart size={17} aria-hidden />{tx("Offer to meet")}</button>
        </div>
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><Check size={12} aria-hidden />{tx("Sends an invitation. You’re connected only if {name} accepts too.", { name: student.firstName })}</p>
      </div>
    </article>
  );
}
