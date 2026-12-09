// Recurring schedule math (pure). Occurrence transactions get a deterministic UUID derived from
// (rule id, date), so processing the same due date twice – after a crash, on two tabs, or on two
// synced devices – can never create a duplicate.
import { addDays, addMonthsAnchored, parts } from './dates';
import type { Recurring } from './types';

export function nextOccurrence(r: Pick<Recurring, 'frequency' | 'interval' | 'anchorDay' | 'calendar'>, cur: string): string {
  const n = Math.max(1, Math.floor(r.interval || 1));
  switch (r.frequency) {
    case 'daily':
    case 'custom':
      return addDays(cur, n);
    case 'weekly':
      return addDays(cur, 7 * n);
    case 'monthly':
      return addMonthsAnchored(cur, n, r.anchorDay, r.calendar);
    case 'yearly':
      return addMonthsAnchored(cur, 12 * n, r.anchorDay, r.calendar);
  }
}

export function anchorDayOf(startDate: string, cal: Recurring['calendar']): number {
  return parts(startDate, cal).d;
}

/** Due (not yet posted) occurrence dates up to and including `today`. */
export function dueDates(r: Recurring, today: string, max = 1000): string[] {
  const out: string[] = [];
  if (!r.enabled || r.deleted) return out;
  let d = r.nextDate;
  while (d <= today && (!r.endDate || d <= r.endDate) && out.length < max) {
    out.push(d);
    d = nextOccurrence(r, d);
  }
  return out;
}

/** Scheduled (future) occurrences within [from, to], used by the calendar and "upcoming". */
export function projectDates(r: Recurring, from: string, to: string, max = 400): string[] {
  const out: string[] = [];
  if (!r.enabled || r.deleted) return out;
  let d = r.nextDate;
  let guard = 0;
  while (d <= to && (!r.endDate || d <= r.endDate) && guard < 5000 && out.length < max) {
    if (d >= from) out.push(d);
    d = nextOccurrence(r, d);
    guard += 1;
  }
  return out;
}

// cyrb53-style hashing, two seeds -> 128 bits for a deterministic UUID (v5-shaped).
function h53(str: string, seed: number): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function deterministicUuid(name: string): string {
  const hex = (h53(name, 1) + h53(name, 7)).slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

export function occurrenceId(ruleId: string, date: string): string {
  return deterministicUuid(`recurring:${ruleId}:${date}`);
}
