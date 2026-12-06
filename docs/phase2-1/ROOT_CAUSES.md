# Root causes and fixes

**A. Professional saw herself in the scheduling modal.** `Scheduler` always rendered `proById(match.proId)`. Fix: show the *other* participant of the match (student for a professional, professional for a student), name and photo.

**B. Contradictory celebration CTA.** The modal always offered "Schedule a coffee chat" regardless of bookings. Fix: `bookingCta()` derives the action from persisted bookings: none → Schedule a coffee chat; scheduled → View coffee chat (Reschedule is a separate secondary action); completed → View completed coffee chat; cancelled → Schedule again. The server still rejects a second active booking per match.

**C. Free, then $15.** Two causes: (1) the "Paid" button in Availability immediately saved `price || 15`, so merely toggling it changed Sarah's price; (2) bookings stored no price, so every screen showed the professional's *current* price. Fix: price is recorded on the booking when it is made and never changed by reschedule; the client sends `expectedPrice` and the server answers 409 if the price changed meanwhile; Availability uses a draft price with an explicit "Save price" and says that existing bookings keep their agreed price. Bookings that predate this show as Free (`priceRecorded: false`).

**D. Slots/time zones.** Slot times are interpreted in one zone (America/New_York, shown as "Eastern Time (ET)", with a local equivalent when the viewer is elsewhere) and stored with the booking. Booking is rejected for taken slots, reschedule releases the old slot and reserves the new one in one statement, cancellation is visible to both sides, and a chat in the future cannot be marked completed.

**Notification/celebration repeat.** Acknowledged matches are remembered per session and in the database (`celebrated` per side); polling cannot reopen them.
