import { useState } from "react";
import type { AvatarStyle } from "../types";

/**
 * Portrait slot. Looks for a local photo at /portraits/<profile id>.jpg (public/portraits), e.g. p-sarah.jpg or u-1a2b3c4d.jpg.
 * Files are matched by the unique profile ID, never by first name, so two people called "Sarah" can never share a photo.
 * When no photo exists it shows a neutral monogram, never a cartoon face.
 */
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
export const portraitUrl = (id: string) => `/portraits/${encodeURIComponent(id)}.jpg`;

export function Avatar({ id, style, name, className = "" }: { id: string; style: AvatarStyle; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`relative inline-block overflow-hidden ${className}`}>
      <span className="absolute inset-0 grid place-items-center text-white [container-type:size]" role={failed ? "img" : undefined} aria-label={failed ? `${name} (no portrait available)` : undefined} aria-hidden={failed ? undefined : true}
        style={{ background: `linear-gradient(135deg, ${style.top}, #29223E)` }}>
        <span className="absolute -right-[20%] -top-[30%] h-[80cqmin] w-[80cqmin] rounded-full bg-white/10" />
        <span className="relative font-bold tracking-wide" style={{ fontSize: "34cqmin" }}>{initials(name)}</span>
      </span>
      {!failed && <img src={portraitUrl(id)} alt={`Portrait of ${name}`} loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover object-top" />}
    </span>
  );
}

/** Image with a graceful fallback (used for hero photography). */
export function PhotoSlot({ src, alt, className = "", children }: { src: string; alt: string; className?: string; children: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden ${className}`}>
      {failed ? children : <img src={src} alt={alt} onError={() => setFailed(true)} className="h-full w-full object-cover" />}
    </div>
  );
}
