// Pure helpers behind the in-app Select and date picker (1.5.1): month grid, keyboard moves, type-ahead and
// search normalisation. Kept free of React/DOM so the rules are unit-tested in Node.
import { addDays, addMonthsAnchored, fromParts, monthLength, parts, weekday } from './dates';
import type { CalendarSystem } from './types';

export interface DayCell {
  iso: string;
  /** day number in the shown calendar */
  d: number;
  inMonth: boolean;
}

/** Always 6 weeks (42 cells) so the picker never changes height between months. */
export function monthGrid(y: number, m: number, cal: CalendarSystem, weekStart: number): DayCell[] {
  const first = fromParts(y, m, 1, cal);
  if (!first) return [];
  const lead = (weekday(first) - weekStart + 7) % 7;
  const start = addDays(first, -lead);
  const len = monthLength(y, m, cal);
  const out: DayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const iso = addDays(start, i);
    const k = i - lead;
    out.push({ iso, d: k >= 0 && k < len ? k + 1 : parts(iso, cal).d, inMonth: k >= 0 && k < len });
  }
  return out;
}

/** Weekday numbers (0 = Sunday) in display order. */
export function weekOrder(weekStart: number): number[] {
  return Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
}

/** Years the picker allows: inside the Jalali algorithm's safe range and the app's ISO format. */
export const YEAR_RANGE: Record<CalendarSystem, [number, number]> = { jalali: [1300, 1499], gregorian: [1921, 2120] };

export function clampYear(y: number, cal: CalendarSystem): number {
  const [lo, hi] = YEAR_RANGE[cal];
  return Math.min(hi, Math.max(lo, y));
}

export function inYearRange(iso: string, cal: CalendarSystem): boolean {
  const y = parts(iso, cal).y;
  const [lo, hi] = YEAR_RANGE[cal];
  return y >= lo && y <= hi;
}

/**
 * Keyboard move inside the day grid. Arrow keys follow what the eye sees: in RTL the grid runs right-to-left,
 * so ArrowLeft goes to the next day. Returns null for keys the grid does not handle.
 */
export function gridMove(iso: string, key: string, opts: { rtl: boolean; cal: CalendarSystem; weekStart: number; shift?: boolean }): string | null {
  const { rtl, cal, weekStart } = opts;
  let next: string;
  switch (key) {
    case 'ArrowRight': next = addDays(iso, rtl ? -1 : 1); break;
    case 'ArrowLeft': next = addDays(iso, rtl ? 1 : -1); break;
    case 'ArrowUp': next = addDays(iso, -7); break;
    case 'ArrowDown': next = addDays(iso, 7); break;
    case 'Home': next = addDays(iso, -((weekday(iso) - weekStart + 7) % 7)); break;
    case 'End': next = addDays(iso, 6 - ((weekday(iso) - weekStart + 7) % 7)); break;
    case 'PageUp':
    case 'PageDown': {
      const n = (key === 'PageUp' ? -1 : 1) * (opts.shift ? 12 : 1);
      next = addMonthsAnchored(iso, n, parts(iso, cal).d, cal);
      break;
    }
    default: return null;
  }
  return inYearRange(next, cal) ? next : iso;
}

/** Arrow/Home/End/Page moves in a list; wraps nothing (like native lists). Returns cur for other keys. */
export function moveIndex(len: number, cur: number, key: string, page = 6): number {
  if (len <= 0) return -1;
  const c = cur < 0 ? -1 : Math.min(cur, len - 1);
  switch (key) {
    case 'ArrowDown': return Math.min(len - 1, c + 1);
    case 'ArrowUp': return c < 0 ? 0 : Math.max(0, c - 1);
    case 'Home': return 0;
    case 'End': return len - 1;
    case 'PageDown': return Math.min(len - 1, Math.max(0, c) + page);
    case 'PageUp': return Math.max(0, c - page);
    default: return c;
  }
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Case/script-insensitive form for search and type-ahead: Arabic ي/ك → Persian, digits → Latin, no ZWNJ/diacritics. */
export function normalizeSearch(s: string): string {
  let out = '';
  for (const ch of s.toLowerCase()) {
    const f = FA_DIGITS.indexOf(ch);
    const a = AR_DIGITS.indexOf(ch);
    if (f >= 0) out += String(f);
    else if (a >= 0) out += String(a);
    else if (ch === 'ي' || ch === 'ى') out += 'ی';
    else if (ch === 'ك') out += 'ک';
    else if (ch === 'ة') out += 'ه';
    else if (ch === 'أ' || ch === 'إ' || ch === 'آ') out += 'ا';
    else if (/[\u200c\u200d\u064b-\u065f\u0670]/.test(ch)) continue;
    else out += ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Strip a leading emoji/symbol so "🍔 خوراک" is found by typing «خ». */
function searchable(label: string): string {
  return normalizeSearch(label).replace(/^[^\p{L}\p{N}]+/u, '');
}

export function matches(label: string, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const l = normalizeSearch(label);
  return l.includes(q);
}

/**
 * Type-ahead like a native list: typing a prefix jumps to the next label starting with it. Repeating one
 * letter cycles through the labels that start with that letter. Returns -1 when nothing matches.
 */
export function typeAhead(labels: string[], buffer: string, from: number): number {
  const b = normalizeSearch(buffer);
  if (!b || !labels.length) return -1;
  const same = b.length > 1 && [...b].every((c) => c === b[0]);
  const q = same ? b[0] : b;
  const start = same || b.length === 1 ? from + 1 : Math.max(0, from);
  for (let k = 0; k < labels.length; k += 1) {
    const i = (start + k) % labels.length;
    if (searchable(labels[i]).startsWith(q)) return i;
  }
  return -1;
}

/** Above or below the trigger, and how tall the popover may be. */
export function placePopover(rect: { top: number; bottom: number; left: number; right: number; width: number }, view: { w: number; h: number }, o: { want: number; minWidth: number; rtl: boolean; gap?: number; margin?: number }) {
  const gap = o.gap ?? 6;
  const margin = o.margin ?? 8;
  const below = view.h - rect.bottom - gap - margin;
  const above = rect.top - gap - margin;
  const down = below >= Math.min(o.want, 240) || below >= above;
  const maxHeight = Math.max(120, Math.min(o.want, down ? below : above));
  const width = Math.min(view.w - margin * 2, Math.max(rect.width, o.minWidth));
  let x = o.rtl ? rect.right - width : rect.left;
  x = Math.max(margin, Math.min(x, view.w - margin - width));
  return { down, maxHeight, width, left: x, top: down ? rect.bottom + gap : undefined, bottom: down ? undefined : view.h - rect.top + gap };
}
