import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface Opt { value: string; label: string }

/** Accessible custom dropdown rendered as a filter chip (button + listbox, keyboard operable). */
export function FilterMenu({ label, value, options, onChange }: { label: string; value: string; options: Opt[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const all: Opt[] = [{ value: "", label: `Any ${label.toLowerCase()}` }, ...options];
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    const idx = Math.max(0, all.findIndex((o) => o.value === value));
    items.current[idx]?.focus();
    return () => document.removeEventListener("mousedown", away);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const key = (e: React.KeyboardEvent) => {
    const i = items.current.findIndex((el) => el === document.activeElement);
    if (e.key === "Escape") { setOpen(false); (root.current?.querySelector("button") as HTMLButtonElement)?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items.current[Math.min(all.length - 1, i + 1)]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items.current[Math.max(0, i - 1)]?.focus(); }
  };

  return (
    <div ref={root} className="relative" onKeyDown={key}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition ${current ? "border-lavender bg-lavender-soft text-lavender-dark" : "border-line bg-white text-midnight hover:border-lavender-soft"}`}>
        {current ? current.label : label}<ChevronDown size={15} aria-hidden className={`transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label={label} className="pop absolute left-0 top-full z-30 mt-2 max-h-72 w-60 overflow-auto rounded-tile border border-line bg-white p-1.5 shadow-soft">
          {all.map((o, i) => (
            <li key={o.value || "any"} role="presentation">
              <button ref={(el) => { items.current[i] = el; }} role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); setOpen(false); }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-cloud focus:bg-cloud focus:outline-none">
                {o.label}{o.value === value && <Check size={15} className="text-lavender" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
