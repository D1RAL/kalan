import { MAX_PLAN_DAYS } from '../../lib/ai/schemas';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local midnight of the day containing `time`. */
export function startOfDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Parses a local `YYYY-MM-DD` date (as an `<input type="date">` gives it) to local midnight. */
export function parseLocalDate(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  return new Date(Number(y), Number(m) - 1, Number(d)).getTime();
}

/** `YYYY-MM-DD` for the local day `offsetDays` after `time`. */
export function localDateString(time: number, offsetDays = 0): string {
  const date = new Date(startOfDay(time));
  date.setDate(date.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Study days before the exam: from today to the day before the exam, 1 to `MAX_PLAN_DAYS`.
 * Rounded, so a daylight-saving change does not add or drop a day.
 */
export function planDays(examDate: string, now: number): { days: number; startsAt: number } {
  const startsAt = startOfDay(now);
  const exam = parseLocalDate(examDate) ?? startsAt + DAY_MS;
  const days = Math.round((exam - startsAt) / DAY_MS);
  return { days: Math.min(MAX_PLAN_DAYS, Math.max(1, days)), startsAt };
}

/** Local midnight of plan day `index` (0-based). */
export function planDayStart(startsAt: number, index: number): number {
  const date = new Date(startsAt);
  date.setDate(date.getDate() + index);
  return date.getTime();
}
