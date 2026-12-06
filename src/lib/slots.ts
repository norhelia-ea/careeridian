// Availability is built from each professional's weekly days/times. Those times are interpreted in ONE zone (SLOT_TZ, Eastern Time for the
// U.S. MVP) and stored with the booking, so every viewer is looking at the same instant. Slots already booked (from the API) are marked taken.
import type { Professional, ProSlot } from "../types";

export const SLOT_TZ = "America/New_York";
export const userTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const ZONES: Record<string, string> = {
  "America/New_York": "Eastern Time (ET)", "America/Chicago": "Central Time (CT)", "America/Denver": "Mountain Time (MT)",
  "America/Phoenix": "Mountain Standard Time (MST)", "America/Los_Angeles": "Pacific Time (PT)", "America/Anchorage": "Alaska Time (AKT)",
  "Pacific/Honolulu": "Hawaii Time (HST)", UTC: "UTC",
};
/** Human-friendly zone name (the IANA id stays the internal representation). */
export const tzLabel = (tz: string) => ZONES[tz] ?? (tz.split("/").pop() ?? tz).replace(/_/g, " ");

const todayIn = (tz: string, now: Date) => now.toLocaleDateString("en-CA", { timeZone: tz }); // YYYY-MM-DD in that zone
const addDays = (d: string, n: number) => { const [y, m, day] = d.split("-").map(Number); return new Date(Date.UTC(y, m - 1, day + n)).toISOString().slice(0, 10); };
const weekday = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();

export interface DaySlots { date: string; label: string; times: { time: string; taken: boolean }[] }

export function slotsFor(pro: Professional, taken: ProSlot[], now = new Date(), maxDays = 6, tz = SLOT_TZ): DaySlots[] {
  const out: DaySlots[] = [];
  const today = todayIn(tz, now);
  for (let i = 1; i <= 21 && out.length < maxDays; i++) {
    const date = addDays(today, i);
    if (!pro.availabilityDays.includes(weekday(date))) continue;
    out.push({
      date,
      label: new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
      times: pro.times.map((time) => ({ time, taken: taken.some((b) => b.proId === pro.id && b.date === date && b.time === time) })),
    });
  }
  return out;
}

const offsetMs = (utcMs: number, tz: string) => {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - utcMs;
};
/** The UTC instant (ms) at which `date` `time` happens in zone `tz`. */
export function instantOf(date: string, time: string, tz: string): number {
  const [y, m, d] = date.split("-").map(Number); const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let t = wall - offsetMs(wall, tz);
  t = wall - offsetMs(t, tz);
  return t;
}
/** "3:00 PM Fri" in the viewer's zone when it differs from the slot zone's wall clock, otherwise null. */
export function localEquivalent(date: string, time: string, slotTz: string, viewerTz = userTz()): string | null {
  const t = instantOf(date, time, slotTz);
  if (offsetMs(t, slotTz) === offsetMs(t, viewerTz)) return null;
  return `${new Date(t).toLocaleString("en-US", { timeZone: viewerTz, weekday: "short", hour: "numeric", minute: "2-digit" })} in your time zone (${tzLabel(viewerTz)})`;
}

export const fmtTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
export const fmtDate = (date: string) => new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
export const hasPassed = (date: string, time: string, tz: string, now = Date.now()) => instantOf(date, time, tz || SLOT_TZ) <= now;
