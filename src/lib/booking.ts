// The call-to-action for a connection follows the persisted booking, never browser state.
import type { Booking } from "../types";

export type BookingState = "none" | "scheduled" | "completed" | "cancelled";
export interface BookingCta { state: BookingState; booking?: Booking; label: string; action: "schedule" | "view" | "viewCompleted" }

export function bookingCta(bookings: Booking[], matchId: string): BookingCta {
  const mine = bookings.filter((b) => b.matchId === matchId).sort((a, b) => b.createdAt - a.createdAt);
  const active = mine.find((b) => b.status === "scheduled");
  if (active) return { state: "scheduled", booking: active, label: "View coffee chat", action: "view" };
  const done = mine.find((b) => b.status === "completed");
  if (done) return { state: "completed", booking: done, label: "View completed coffee chat", action: "viewCompleted" };
  if (mine.length) return { state: "cancelled", booking: mine[0], label: "Schedule again", action: "schedule" };
  return { state: "none", label: "Schedule a coffee chat", action: "schedule" };
}
