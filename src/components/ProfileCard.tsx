import { Bookmark, Check, Clock, Globe2, Heart, X } from "lucide-react";
import type { Professional } from "../types";
import { Avatar } from "./Avatar";

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const priceLabel = (p: Professional) => (p.price === 0 ? "Free" : `$${p.price}`);

export function ProfileCard({
  pro, saved, onPass, onConnect, onSave, disabled, leaving,
}: { pro: Professional; saved: boolean; onPass: () => void; onConnect: () => void; onSave: () => void; disabled?: boolean; leaving?: "pass" | "connect" | null }) {
  const shown = pro.canHelp.slice(0, 3);
  return (
    <article className={`overflow-hidden rounded-card border border-line bg-white shadow-soft ${leaving ? `leave-${leaving}` : "pop"}`} aria-label={`Profile of ${pro.firstName} ${pro.lastName}`}>
      <div className="relative h-40 w-full bg-cloud sm:h-64 lg:h-60">
        <Avatar style={pro.avatar} photo={pro.photo} name={`${pro.firstName} ${pro.lastName}`} className="h-full w-full" />
        <button onClick={onSave} aria-pressed={saved} aria-label={saved ? "Remove from saved profiles" : "Save profile"}
          className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-lavender shadow-soft transition hover:scale-105">
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
        <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-muted">Demo profile · synthetic</span>
      </div>
      <div className="space-y-3 p-5">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">{pro.firstName} {pro.lastName}</h2>
          <p className="text-[15px] font-semibold">{pro.title} · {pro.industry} <span className="font-medium text-muted">· {pro.years} yrs</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <span className="flex items-center gap-1.5 font-medium"><Globe2 size={15} className="text-lavender" aria-hidden />{pro.languages.join(" · ")}</span>
          <span className="flex items-center gap-1.5 text-muted"><Clock size={15} aria-hidden />20 min · {pro.availabilityDays.map((d) => DAY[d]).join(", ")}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${pro.price === 0 ? "bg-sage text-sage-dark" : "bg-peach text-midnight"}`}>{priceLabel(pro)}</span>
        </div>
        <ul className="flex flex-wrap gap-2" aria-label="Can help with">
          {shown.map((c) => <li key={c} className="chip">{c}</li>)}
          {pro.canHelp.length > shown.length && <li className="chip-plain">+{pro.canHelp.length - shown.length}</li>}
        </ul>
        <p className="line-clamp-2 hidden text-sm leading-relaxed text-muted sm:block">“{pro.bio}”</p>
        <div className="flex items-center gap-3 pt-1">
          <button onClick={onPass} disabled={disabled} aria-label={`Pass on ${pro.firstName}`} className="btn-ghost h-12 w-12 shrink-0 !p-0"><X size={20} /></button>
          <button onClick={onConnect} disabled={disabled} className="btn-primary h-12 flex-1 text-base"><Heart size={17} aria-hidden />Let’s connect</button>
        </div>
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><Check size={12} aria-hidden />Sends a request. It’s a match only if {pro.firstName} accepts too.</p>
      </div>
    </article>
  );
}
