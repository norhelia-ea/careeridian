// Simulated availability: built from each professional's weekly days/times. No external calendar is used.
import type { Booking, Professional } from "../types";

export const userTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export interface DaySlots { date: string; label: string; times: { time: string; taken: boolean }[] }

export function slotsFor(pro: Professional, bookings: Booking[], now = new Date(), maxDays = 6): DaySlots[] {
  const out: DaySlots[] = [];
  for (let i = 1; i <= 21 && out.length < maxDays; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (!pro.availabilityDays.includes(d.getDay())) continue;
    const date = ymd(d);
    out.push({
      date,
      label: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
      times: pro.times.map((time) => ({
        time,
        taken: bookings.some((b) => b.proId === pro.id && b.status === "scheduled" && b.date === date && b.time === time),
      })),
    });
  }
  return out;
}

export const fmtTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
export const fmtDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
