// Calendar-aware date helpers. Dates are stored as ISO 'YYYY-MM-DD' (Gregorian).
// Persian mode uses Jalali month/year boundaries and Saturday week start;
// English mode uses Gregorian boundaries and Monday week start.
import {
  d2g,
  g2d,
  gregorianMonthLength,
  isoToJalali,
  jalaliMonthLength,
  jalaliToIso,
  JALALI_MONTHS
} from './jalali';
import type { CalendarSystem, Lang } from './types';

const p2 = (n: number) => String(n).padStart(2, '0');

export const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIso(s: string): boolean {
  if (!ISO_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= gregorianMonthLength(y, m);
}

export function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function todayIso(): string {
  return dateToIso(new Date());
}

export function isoToDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return g2d(y, m, d);
}

export function dayToIso(day: number): string {
  const g = d2g(day);
  return `${g.gy}-${p2(g.gm)}-${p2(g.gd)}`;
}

export function addDays(iso: string, n: number): string {
  return dayToIso(isoToDay(iso) + n);
}

export function diffDays(a: string, b: string): number {
  return isoToDay(b) - isoToDay(a);
}

/** 0 = Sunday … 6 = Saturday (same as Date#getDay). */
export function weekday(iso: string): number {
  // JDN 0 was a Monday; JDN mod 7: 0=Mon
  return (isoToDay(iso) + 1) % 7;
}

export const calOf = (lang: Lang): CalendarSystem => (lang === 'fa' ? 'jalali' : 'gregorian');
export const weekStartOf = (lang: Lang): number => (lang === 'fa' ? 6 : 1);

export interface YMD {
  y: number;
  m: number;
  d: number;
}

export function parts(iso: string, cal: CalendarSystem): YMD {
  if (cal === 'jalali') {
    const j = isoToJalali(iso);
    return { y: j.jy, m: j.jm, d: j.jd };
  }
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

export function monthLength(y: number, m: number, cal: CalendarSystem): number {
  return cal === 'jalali' ? jalaliMonthLength(y, m) : gregorianMonthLength(y, m);
}

/** Build an ISO date from calendar parts, null if impossible (round-trip validated). */
export function fromParts(y: number, m: number, d: number, cal: CalendarSystem): string | null {
  if (cal === 'jalali') return jalaliToIso(y, m, d);
  const iso = `${String(y).padStart(4, '0')}-${p2(m)}-${p2(d)}`;
  return isValidIso(iso) ? iso : null;
}

export function monthKey(iso: string, cal: CalendarSystem): string {
  const p = parts(iso, cal);
  return `${p.y}-${p2(p.m)}`;
}

export function yearKey(iso: string, cal: CalendarSystem): string {
  return String(parts(iso, cal).y);
}

export function quarterKey(iso: string, cal: CalendarSystem): string {
  const p = parts(iso, cal);
  return `${p.y}-Q${Math.ceil(p.m / 3)}`;
}

export function monthRange(iso: string, cal: CalendarSystem): [string, string] {
  const p = parts(iso, cal);
  return [fromParts(p.y, p.m, 1, cal)!, fromParts(p.y, p.m, monthLength(p.y, p.m, cal), cal)!];
}

export function yearRange(iso: string, cal: CalendarSystem): [string, string] {
  const p = parts(iso, cal);
  return [fromParts(p.y, 1, 1, cal)!, fromParts(p.y, 12, monthLength(p.y, 12, cal), cal)!];
}

export function weekRange(iso: string, weekStart: number): [string, string] {
  const back = (weekday(iso) - weekStart + 7) % 7;
  const s = addDays(iso, -back);
  return [s, addDays(s, 6)];
}

/** Shift a (y, m) month pair by n months. */
export function shiftMonth(y: number, m: number, n: number): { y: number; m: number } {
  const t = y * 12 + (m - 1) + n;
  return { y: Math.floor(t / 12), m: (t % 12 + 12) % 12 + 1 };
}

/** First day of the month n months from the month containing iso. */
export function addMonthsStart(iso: string, n: number, cal: CalendarSystem): string {
  const p = parts(iso, cal);
  const s = shiftMonth(p.y, p.m, n);
  return fromParts(s.y, s.m, 1, cal)!;
}

/** Same anchor day n months later, clamped to the month's last day. */
export function addMonthsAnchored(iso: string, n: number, anchorDay: number, cal: CalendarSystem): string {
  const p = parts(iso, cal);
  const s = shiftMonth(p.y, p.m, n);
  const d = Math.min(anchorDay, monthLength(s.y, s.m, cal));
  return fromParts(s.y, s.m, d, cal)!;
}

const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const EN_MONTHS_SHORT = EN_MONTHS.map((m) => m.slice(0, 3));
const FA_WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
const EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function monthName(m: number, lang: Lang, short = false): string {
  if (lang === 'fa') return JALALI_MONTHS[m - 1];
  return (short ? EN_MONTHS_SHORT : EN_MONTHS)[m - 1];
}

export function weekdayName(dow: number, lang: Lang, short = false): string {
  if (lang === 'fa') {
    const n = FA_WEEKDAYS[dow];
    return short ? n.charAt(0) : n;
  }
  return short ? EN_WEEKDAYS[dow].slice(0, 3) : EN_WEEKDAYS[dow];
}

export { JALALI_MONTHS };
