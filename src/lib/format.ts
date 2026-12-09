// Date display. Persian mode shows Jalali dates (computed by our own converter, verified against
// Intl 'fa-IR-u-ca-persian' in tests); English mode shows Gregorian dates.
import { monthName, parts, weekday, weekdayName } from './dates';
import { fmtDigits } from './money';
import type { Lang } from './types';

export interface DateFmt {
  lang: Lang;
  digits: 'locale' | 'latin';
  dateStyle: 'long' | 'short';
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function formatDate(iso: string, o: DateFmt): string {
  if (!iso) return '';
  if (o.lang === 'fa') {
    const p = parts(iso, 'jalali');
    const s = o.dateStyle === 'short' ? `${p.y}/${p2(p.m)}/${p2(p.d)}` : `${p.d} ${monthName(p.m, 'fa')} ${p.y}`;
    return fmtDigits(s, o);
  }
  if (o.dateStyle === 'short') return iso;
  const p = parts(iso, 'gregorian');
  return `${p.d} ${monthName(p.m, 'en', true)} ${p.y}`;
}

/** "شنبه، ۲۸ آبان ۱۴۰۴" / "Saturday, 28 November 2025" */
export function formatDateFull(iso: string, o: Pick<DateFmt, 'lang' | 'digits'>): string {
  const wd = weekdayName(weekday(iso), o.lang);
  if (o.lang === 'fa') {
    const p = parts(iso, 'jalali');
    return `${wd}، ${fmtDigits(`${p.d}`, o)} ${monthName(p.m, 'fa')} ${fmtDigits(p.y, o)}`;
  }
  const p = parts(iso, 'gregorian');
  return `${wd}, ${p.d} ${monthName(p.m, 'en')} ${p.y}`;
}

/** Secondary line on the date card: the other calendar, e.g. "18 November 2025". */
export function formatGregorianLong(iso: string): string {
  const p = parts(iso, 'gregorian');
  return `${p.d} ${monthName(p.m, 'en')} ${p.y}`;
}

export function monthLabel(key: string, lang: Lang, digits: 'locale' | 'latin', withYear = false): string {
  const [y, m] = key.split('-').map(Number);
  const name = monthName(m, lang, lang === 'en');
  return withYear ? `${name} ${fmtDigits(y, { lang, digits })}` : name;
}
