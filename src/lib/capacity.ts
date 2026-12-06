// Monthly capacity uses the same UTC calendar month as the API (backend/app.py: month_start_ms).
import type { Match } from "../types";
export const monthStartUtc = () => Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1);
export const usedThisMonth = (matches: Match[], proId: string) => matches.filter((m) => m.proId === proId && m.createdAt >= monthStartUtc()).length;
