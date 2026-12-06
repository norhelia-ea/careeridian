export type Role = "student" | "professional";
export type RecMode = "baseline" | "ai";

export interface AvatarStyle {
  bg: string; // background color
  skin: string;
  hair: string;
  top: string; // clothing color
  hairStyle: "long" | "short" | "bun" | "curly" | "bald";
}

export interface Professional {
  id: string;
  firstName: string;
  lastName: string;
  title: string; // "Senior Data Analyst"
  industry: string; // "FinTech"
  field: string; // matching field: Data Analytics | Finance | Technology | ...
  years: number;
  languages: string[];
  bio: string;
  canHelp: string[];
  interestedIn: string;
  interests: string[]; // same vocabulary as student interests
  transitionFrom: string[]; // fields they moved from, if any (used only when true)
  availabilityDays: number[]; // 0 = Sunday
  times: string[]; // "09:00"
  monthlyCapacity: number;
  price: number; // 0 = free
  photo?: string; // optional path under /public, e.g. "/portraits/sarah.jpg"
  avatar: AvatarStyle;
  demo: true;
}

export interface Student {
  id: string;
  firstName: string;
  university: string;
  level: string;
  fieldOfStudy: string;
  background: string; // "7 years of financial-sector experience"
  backgroundField: string; // "Finance"
  interests: string[];
  goals: string[];
  wantsToLearn: string;
  languages: string[];
  preferredLanguage: string; // language preferred for a first coffee chat; "" = no preference
  preferSameLanguage: boolean; // prioritize professionals who speak preferredLanguage
  avatar: AvatarStyle;
  demo: true;
}

export type RequestStatus = "pending" | "accepted" | "passed";

export interface ConnectionRequest {
  id: string;
  studentId: string;
  proId: string;
  status: RequestStatus;
  createdAt: number;
  mode: RecMode; // recommendation mode that surfaced the professional
  demoSeed?: boolean; // pre-loaded demo request (not real activity)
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
  | "mode_changed";

export interface AppEvent {
  id: string;
  type: EventType;
  at: number;
  mode: RecMode;
  role: Role;
  payload?: Record<string, string | number | boolean>;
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
