import { describe, expect, it } from 'vitest';
import { en, fa, translate } from '../src/lib/i18n';
import { formatDate } from '../src/lib/format';

describe('Persian and English modes', () => {
  it('every key is translated in both languages', () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(fa)) {
      if (k === 'hello_suffix') continue;
      expect(v.trim().length, k).toBeGreaterThan(0);
    }
  });
  it('interpolates variables', () => {
    expect(translate('fa', 'err_insufficient', { a: 'ملت' })).toBe('موجودی «ملت» کافی نیست');
    expect(translate('en', 'results', { n: 5 })).toBe('5 results');
  });
  it('formats dates as Jalali with Persian digits (fa) and Gregorian (en)', () => {
    expect(formatDate('2025-11-19', { lang: 'fa', digits: 'locale', dateStyle: 'long' })).toBe('۲۸ آبان ۱۴۰۴');
    expect(formatDate('2025-11-19', { lang: 'fa', digits: 'locale', dateStyle: 'short' })).toBe('۱۴۰۴/۰۸/۲۸');
    expect(formatDate('2025-11-19', { lang: 'en', digits: 'locale', dateStyle: 'long' })).toBe('19 Nov 2025');
    expect(formatDate('2025-11-19', { lang: 'en', digits: 'locale', dateStyle: 'short' })).toBe('2025-11-19');
  });
});
