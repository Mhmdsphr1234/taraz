import { describe, expect, it } from 'vitest';
import { checkConversion, convertValue, formatAmountInput, formatCompact, formatMoney, formatNumber, normalizeDigits, parseAmount, toPersianDigits, unitName } from '../src/lib/money';

describe('amount parsing', () => {
  it('accepts English, Persian and Arabic digits and separators', () => {
    expect(parseAmount('1,250,000')).toEqual({ ok: true, value: 1250000 });
    expect(parseAmount('۱٬۲۵۰٬۰۰۰')).toEqual({ ok: true, value: 1250000 });
    expect(parseAmount('١٢٣٤٥')).toEqual({ ok: true, value: 12345 });
    expect(normalizeDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
  });
  it('rejects zero, negative, decimals, garbage and >15 digits', () => {
    expect(parseAmount('0')).toEqual({ ok: false, error: 'zero' });
    expect(parseAmount('-5').ok).toBe(false);
    expect(parseAmount('12.5').ok).toBe(false);
    expect(parseAmount('12٫5').ok).toBe(false);
    expect(parseAmount('abc').ok).toBe(false);
    expect(parseAmount('')).toEqual({ ok: false, error: 'empty' });
    expect(parseAmount('1234567890123456')).toEqual({ ok: false, error: 'too_long' });
    expect(parseAmount('999999999999999')).toEqual({ ok: true, value: 999999999999999 });
    expect(parseAmount('0', { allowZero: true })).toEqual({ ok: true, value: 0 });
  });
});

describe('currency formatting (fa / en modes)', () => {
  it('formats with Persian digits in fa mode and en-US in English mode', () => {
    expect(formatNumber(18500000, { lang: 'fa', digits: 'locale' })).toBe('۱۸٬۵۰۰٬۰۰۰');
    expect(formatNumber(18500000, { lang: 'en', digits: 'locale' })).toBe('18,500,000');
    expect(formatNumber(18500000, { lang: 'fa', digits: 'latin' })).toBe('18,500,000');
    expect(formatMoney(350000, 'toman', { lang: 'fa', digits: 'locale' })).toBe('۳۵۰٬۰۰۰ تومان');
    expect(formatMoney(350000, 'rial', { lang: 'en', digits: 'locale' })).toBe('350,000 Rial');
    expect(unitName('rial', 'fa')).toBe('ریال');
    expect(toPersianDigits('1404')).toBe('۱۴۰۴');
  });
  it('compact form', () => {
    expect(formatCompact(12_750_000, { lang: 'fa', digits: 'locale' })).toBe('۱۲.۷۵M');
    expect(formatCompact(20_000_000, { lang: 'en', digits: 'locale' })).toBe('20M');
    expect(formatCompact(5_000, { lang: 'en', digits: 'locale' })).toBe('5K');
  });
  it('live input formatting', () => {
    expect(formatAmountInput('۱۲۳۴۵۶۷', { lang: 'fa', digits: 'locale' })).toBe('۱٬۲۳۴٬۵۶۷');
    expect(formatAmountInput('00a12,3', { lang: 'en', digits: 'locale' })).toBe('123');
  });
});

describe('currency conversion checks', () => {
  it('blocks ÷10 when an amount is not divisible by 10', () => {
    expect(checkConversion([100, 25], 'toToman')).toEqual({ ok: false, error: 'not_divisible', value: 25 });
    expect(checkConversion([100, 250], 'toToman')).toEqual({ ok: true });
  });
  it('blocks ×10 when the result would exceed 15 digits / safe integers', () => {
    expect(checkConversion([999_999_999_999_999], 'toRial').ok).toBe(false);
    expect(checkConversion([99_999_999_999_999], 'toRial').ok).toBe(true);
  });
  it('converts exactly', () => {
    expect(convertValue(12345, 'toRial')).toBe(123450);
    expect(convertValue(123450, 'toToman')).toBe(12345);
  });
});
