// Plain-language text and destination for each in-app notification. Persistence/deduplication happens on the server (UNIQUE(user, kind, ref)).
import { fmtDate, fmtTime } from "./slots";
import type { AppNotification, Snapshot } from "../types";

const nameOf = (s: Pick<Snapshot, "students" | "pros">, id?: unknown): string => {
  const p = s.pros.find((x) => x.id === id);
  if (p) return `${p.firstName} ${p.lastName}`;
  return s.students.find((x) => x.id === id)?.firstName ?? "Someone";
};

export interface NotificationView { title: string; detail: string; page: "requests" | "matches" | "chats"; demo: boolean }

export function describeNotification(n: AppNotification, s: Pick<Snapshot, "students" | "pros">): NotificationView {
  const pl = n.payload;
  const when = (date?: unknown, time?: unknown) => (date && time ? `${fmtDate(String(date))} · ${fmtTime(String(time))}` : "");
  switch (n.kind) {
    case "request_received": {
      const from = nameOf(s, pl.fromId);
      return { title: `${from} wants to connect with you`, detail: "Review the request and accept or pass. Nothing happens unless you say yes.", page: s.pros.some((p) => p.id === pl.fromId) ? "matches" : "requests", demo: false };
    }
    case "request_accepted": {
      const by = nameOf(s, pl.byId);
      return { title: `${by} accepted your request. You’re connected!`, detail: pl.simulated ? "Demo response from a synthetic profile." : "You can now schedule a 20-minute coffee chat.", page: "matches", demo: !!pl.simulated };
    }
    case "booking_scheduled": {
      return { title: "A coffee chat was scheduled", detail: when(pl.date, pl.time), page: "chats", demo: false };
    }
    case "booking_rescheduled":
      return { title: "A coffee chat was rescheduled", detail: when(pl.date, pl.time), page: "chats", demo: false };
    case "booking_cancelled":
      return { title: "A coffee chat was cancelled", detail: when(pl.date, pl.time), page: "chats", demo: false };
  }
}
