// Consolidates items that say substantially the same thing (e.g. "Understand the U.S. job market" and
// "Understand the U.S. job market for analytics"). The more specific (longer) wording is kept; nothing else is dropped.
const STOP = new Set(["the", "a", "an", "of", "in", "my", "to", "for", "and", "or", "on", "i", "want", "el", "la", "los", "las", "de", "del", "en", "mi", "mis", "para", "y", "o", "un", "una", "que", "con", "u", "s"]);
const tokens = (s: string) => new Set(s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)));
const subset = (a: Set<string>, b: Set<string>) => a.size > 0 && [...a].every((w) => b.has(w));

export function similar(a: string, b: string): boolean {
  const x = tokens(a), y = tokens(b);
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  if (subset(x, y) || subset(y, x)) return true;
  const inter = [...x].filter((w) => y.has(w)).length;
  return inter / (x.size + y.size - inter) >= 0.7;
}

export function dedupeSimilar(items: string[]): string[] {
  const out: string[] = [];
  for (const raw of items) {
    const it = raw.trim();
    if (!it) continue;
    const i = out.findIndex((o) => similar(o, it));
    if (i === -1) out.push(it);
    else if (it.length > out[i].length) out[i] = it;
  }
  return out;
}
