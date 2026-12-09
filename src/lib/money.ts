// Money rules: every amount is an integer (no floating point), > 0 for transactions,
// at most 15 digits, in the single app currency (Toman or Rial).
import type { Currency, Lang } from './types';

export const MAX_DIGITS = 15;

/** Convert Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII digits. */
export function normalizeDigits(s: string): string {
  return String(s)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function toPersianDigits(s: string | number): string {
  return String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

export type AmountError = 'empty' | 'format' | 'zero' | 'too_long';
export type AmountResult = { ok: true; value: number } | { ok: false; error: AmountError };

/**
 * Parse a user-typed amount. Accepts fa/ar/en digits and thousands separators
 * (',', '٬', '،', spaces, '_'). Rejects decimals, signs and anything non-numeric.
 */
export function parseAmount(input: string, opts: { allowZero?: boolean } = {}): AmountResult {
  const s = normalizeDigits(String(input ?? '')).replace(/[,،٬\s_\u200c\u200f\u200e]/g, '');
  if (s === '') return { ok: false, error: 'empty' };
  if (!/^\d+$/.test(s)) return { ok: false, error: 'format' };
  const trimmed = s.replace(/^0+(?=\d)/, '');
  if (trimmed.length > MAX_DIGITS) return { ok: false, error: 'too_long' };
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) return { ok: false, error: 'too_long' };
  if (value === 0 && !opts.allowZero) return { ok: false, error: 'zero' };
  return { ok: true, value };
}

export function isValidAmount(n: unknown, allowZero = false): n is number {
  return (
    typeof n === 'number' &&
    Number.isSafeInteger(n) &&
    (allowZero ? n >= 0 : n > 0) &&
    String(n).length <= MAX_DIGITS
  );
}

export interface NumFmt {
  lang: Lang;
  digits: 'locale' | 'latin';
}

const nfCache = new Map<string, Intl.NumberFormat>();
function nf(loc: string, opts?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const k = loc + JSON.stringify(opts ?? {});
  let f = nfCache.get(k);
  if (!f) {
    f = new Intl.NumberFormat(loc, opts);
    nfCache.set(k, f);
  }
  return f;
}

const usePersian = (o: NumFmt) => o.lang === 'fa' && o.digits === 'locale';

/** Thousands-separated integer: fa-IR in Persian mode, en-US in English mode. */
export function formatNumber(n: number, o: NumFmt): string {
  return nf(usePersian(o) ? 'fa-IR' : 'en-US', { maximumFractionDigits: 0 }).format(n);
}

/** Digits only (dates, counts, percents) in the active digit system. */
export function fmtDigits(s: string | number, o: NumFmt): string {
  return usePersian(o) ? toPersianDigits(s) : String(s);
}

export function unitName(c: Currency, lang: Lang): string {
  if (lang === 'fa') return c === 'rial' ? 'ریال' : 'تومان';
  return c === 'rial' ? 'Rial' : 'Toman';
}

export function formatMoney(n: number, c: Currency, o: NumFmt): string {
  return `${formatNumber(n, o)} ${unitName(c, o.lang)}`;
}

/** Compact form like 12.75M / ۱۲.۷۵M used by chart axes and the donut center. */
export function formatCompact(n: number, o: NumFmt): string {
  const abs = Math.abs(n);
  let v: string;
  if (abs >= 1e12) v = trim(n / 1e12) + 'T';
  else if (abs >= 1e9) v = trim(n / 1e9) + 'B';
  else if (abs >= 1e6) v = trim(n / 1e6) + 'M';
  else if (abs >= 1e3) v = trim(n / 1e3) + 'K';
  else v = String(n);
  return fmtDigits(v, o);
}
function trim(x: number): string {
  return String(Math.round(x * 100) / 100);
}

/** Live-format digits typed into an amount field (keeps only digits, adds separators). */
export function formatAmountInput(raw: string, o: NumFmt): string {
  const digits = normalizeDigits(raw).replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_DIGITS);
  if (!digits) return '';
  return formatNumber(Number(digits), o);
}

export type ConversionDirection = 'toRial' | 'toToman';
export type ConversionCheck = { ok: true } | { ok: false; error: 'not_divisible' | 'overflow'; value: number };

/** Validate an explicit ×10 (Toman→Rial) or ÷10 (Rial→Toman) conversion of every amount. */
export function checkConversion(values: number[], dir: ConversionDirection): ConversionCheck {
  for (const v of values) {
    if (dir === 'toToman' && v % 10 !== 0) return { ok: false, error: 'not_divisible', value: v };
    if (dir === 'toRial' && (!Number.isSafeInteger(v * 10) || String(v * 10).length > MAX_DIGITS))
      return { ok: false, error: 'overflow', value: v };
  }
  return { ok: true };
}

export function convertValue(v: number, dir: ConversionDirection): number {
  return dir === 'toRial' ? v * 10 : v / 10;
}

export function percent(part: number, whole: number): number {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}
