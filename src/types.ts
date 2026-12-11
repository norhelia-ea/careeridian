export type Role = "student" | "professional";
export type RecMode = "baseline" | "enhanced";

export interface AvatarStyle { top: string; photo?: number } // top = monogram color; photo = upload version for registered users (0/undefined = none) // color used by the monogram fallback

export interface Professional {
  id: string;
  role: "professional";
  firstName: string;
  lastName: string;
  title: string;
  industry: string;
  field: string; // functional area (same vocabulary as student interests)
  years: number;
  background: string;
  bio: string;
  expertise: string[];
  canHelp: string[];
  interestedIn: string;
  interests: string[]; // types of students / interests they want to connect with
  transitionFrom: string[];
  networkingObjectives: string;
  specialties: string[]; // optional focus areas (suggested + custom); NOT used by baseline or Enhanced Rules scoring
  languages: string[];
  preferredLanguage: string; // "" = no preference
  preferSameLanguage: boolean;
  availabilityDays: number[]; // 0 = Sunday
  times: string[];
  monthlyCapacity: number;
  price: number; // 0 = free
  avatar: AvatarStyle;
  synthetic: boolean; // true only for built-in demo people
}

export interface Student {
  id: string;
  role: "student";
  firstName: string;
  lastName: string; // only returned for the user's own profile
  university: string;
  level: string;
  fieldOfStudy: string;
  background: string;
  backgroundField: string;
  interests: string[];
  goals: string[];
  wantsToLearn: string;
  networkingObjectives: string;
  specialties: string[]; // optional focus areas (suggested + custom); NOT used by baseline or Enhanced Rules scoring
  learnTopics: string[]; // topics the student wants to learn about (Phase 2.2 chips); NOT used by scoring
  peopleToMeet: string[]; // Phase 3.1: approved types of people the student wants to meet (free-text chips); sent to AI matching only
  languages: string[];
  preferredLanguage: string; // language preferred for a first coffee chat; "" = no preference
  preferSameLanguage: boolean;
  availabilityDays: number[];
  timeWindows: string[];
  meetingFormat: string;
  avatar: AvatarStyle;
  synthetic: boolean;
}

export type Person = Student | Professional;
export interface Identity { id: string; role: Role; name: string; synthetic: boolean }

export type RequestStatus = "pending" | "accepted" | "passed";

export interface ConnectionRequest {
  id: string;
  rankMethod?: string | null;      // what ordered the sender's list: baseline | enhanced | live_ai | cached_ai | rule_based_fallback | unverified | null
  rankPosition?: number | null;
  studentId: string;
  proId: string;
  initiatedBy: Role;
  status: RequestStatus;
  createdAt: number;
  mode: RecMode; // recommendation mode in use when it was sent
  demoSeed?: boolean; // pre-loaded demo request between synthetic people
  simulated?: boolean; // answered by the demo-only simulator (a synthetic profile), never by a person
}

export interface Match {
  id: string;
  studentId: string;
  proId: string;
  createdAt: number;
  coachVariant: number;
  celebrated: { student: boolean; professional: boolean };
}

export interface Booking {
  id: string;
  matchId: string;
  studentId: string;
  proId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  tz: string;
  status: "scheduled" | "completed" | "cancelled";
  notes: string;
  reflection: string;
  followUpDraft: string;
  reminderDate: string;
  createdAt: number;
  price: number; // agreed when the chat was booked; does not follow later changes to the professional's price
  priceRecorded: boolean; // false = booked before prices were recorded (shown as free)
}

export type EventType =
  | "profile_viewed"
  | "profile_passed"
  | "profile_saved"
  | "connection_requested"
  | "connection_accepted"
  | "connection_passed"
  | "match_created"
  | "coffee_chat_scheduled"
  | "coffee_chat_rescheduled"
  | "coffee_chat_cancelled"
  | "coffee_chat_completed"
  | "topics_viewed"
  | "topics_regenerated"
  | "follow_up_created"
  | "mode_changed"
  | "survey";

export interface AppEvent {
  id: string;
  userId?: string | null;
  type: EventType;
  at: number;
  mode: RecMode;
  role: Role | null;
  payload?: Record<string, string | number | boolean>;
  simulated?: boolean; // produced by the demo-only simulator; excluded from genuine-behaviour metrics
}

export interface Survey {
  id: string;
  at: number;
  mode: RecMode;
  timeToRelevantSec: number | null;
  relevance: number; // 1-5
  comfort: number; // 1-5
  pressure: number; // 1-5 (higher = more pressure)
  topicsUseful: number; // 1-5
  repeatIntent: number; // 1-5
  comment: string;
}

export interface Explanation {
  text: string;
  signals: string[]; // the real attribute overlaps the text is built from
  simulated: boolean;
}

export interface ScoredPro {
  pro: Professional;
  score: number;
  signals: string[];
  explanation: Explanation | null; // null in baseline mode
}

export interface ScoredStudent {
  student: Student;
  score: number;
  signals: string[];
  explanation: Explanation | null; // null in baseline mode
}

export interface ProSlot { proId: string; date: string; time: string }

/** Everything the API returns for one signed-in demo identity (GET /api/bootstrap). */
export interface Snapshot {
  me: { id: string; role: Role };
  students: Student[];
  pros: Professional[];
  requests: ConnectionRequest[];
  matches: Match[];
  bookings: Booking[];
  proSlots: ProSlot[];
  saved: string[];
  passed: string[];
  eligible: string[]; // ids of counterparts this user may still contact
  events: AppEvent[];
  identities: Identity[];
  notifications: AppNotification[];
  demoTools: boolean;
  demoMaintenance?: boolean; // false on the hosted demo: destructive maintenance is hidden and refused by the server
  slotTz: string; // IANA zone in which professionals' weekly times are interpreted
}

export type NotificationKind = "request_received" | "request_accepted" | "booking_scheduled" | "booking_rescheduled" | "booking_cancelled";
export interface AppNotification {
  id: string;
  kind: NotificationKind;
  ref: string;
  payload: Record<string, string | number | boolean>;
  createdAt: number;
  read: boolean;
}
