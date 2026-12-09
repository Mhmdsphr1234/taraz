import { describe, expect, it } from 'vitest';
import { isJalaliLeap, jalaliMonthLength, jalaliToIso, isoToJalali } from '../src/lib/jalali';
import { addDays, monthRange, weekRange, weekday, yearRange, addMonthsAnchored, monthKey, fromParts } from '../src/lib/dates';

describe('Jalali conversion', () => {
  it('converts known dates', () => {
    expect(isoToJalali('2025-03-21')).toEqual({ jy: 1404, jm: 1, jd: 1 });
    expect(isoToJalali('2025-11-19')).toEqual({ jy: 1404, jm: 8, jd: 28 });
    expect(jalaliToIso(1404, 8, 28)).toBe('2025-11-19');
    expect(jalaliToIso(1403, 12, 30)).toBe('2025-03-20');
    expect(isoToJalali('2024-03-20')).toEqual({ jy: 1403, jm: 1, jd: 1 });
  });
  it('handles leap years', () => {
    expect(isJalaliLeap(1399)).toBe(true);
    expect(isJalaliLeap(1403)).toBe(true);
    expect(isJalaliLeap(1404)).toBe(false);
    expect(isJalaliLeap(1408)).toBe(true);
    expect(jalaliMonthLength(1403, 12)).toBe(30);
    expect(jalaliMonthLength(1404, 12)).toBe(29);
  });
  it('rejects impossible dates by round-trip validation', () => {
    expect(jalaliToIso(1404, 12, 30)).toBeNull(); // 30 Esfand in a non-leap year
    expect(jalaliToIso(1404, 7, 31)).toBeNull(); // Mehr has 30 days
    expect(jalaliToIso(1404, 13, 1)).toBeNull();
    expect(jalaliToIso(1404, 0, 1)).toBeNull();
  });
  it('round-trips every day for 1395–1415 and matches Intl persian calendar', () => {
    const fmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
    let d = '2016-03-20';
    let checked = 0;
    while (d < '2036-03-20') {
      const j = isoToJalali(d);
      expect(jalaliToIso(j.jy, j.jm, j.jd)).toBe(d);
      if (checked % 7 === 0) {
        const p = Object.fromEntries(fmt.formatToParts(new Date(d + 'T00:00:00Z')).map((x) => [x.type, x.value]));
        expect([Number(p.year ?? p.relatedYear), Number(p.month), Number(p.day)]).toEqual([j.jy, j.jm, j.jd]);
      }
      d = addDays(d, 1);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(7000);
  });
});

describe('calendar boundaries', () => {
  it('Jalali month and year boundaries in Persian mode', () => {
    expect(monthRange('2025-11-19', 'jalali')).toEqual(['2025-10-23', '2025-11-21']); // Aban 1404
    expect(yearRange('2025-11-19', 'jalali')).toEqual(['2025-03-21', '2026-03-20']);
    expect(monthRange('2025-03-10', 'jalali')).toEqual(['2025-02-19', '2025-03-20']); // Esfand 1403 (leap: 30 days)
    expect(monthKey('2025-11-19', 'jalali')).toBe('1404-08');
  });
  it('Gregorian boundaries in English mode', () => {
    expect(monthRange('2024-02-10', 'gregorian')).toEqual(['2024-02-01', '2024-02-29']);
    expect(yearRange('2025-11-19', 'gregorian')).toEqual(['2025-01-01', '2025-12-31']);
  });
  it('weeks start on Saturday (fa) and Monday (en)', () => {
    expect(weekday('2025-11-22')).toBe(6); // Saturday
    expect(weekRange('2025-11-19', 6)).toEqual(['2025-11-15', '2025-11-21']);
    expect(weekRange('2025-11-19', 1)).toEqual(['2025-11-17', '2025-11-23']);
    expect(weekRange('2025-11-15', 6)[0]).toBe('2025-11-15');
  });
  it('anchored month stepping clamps to month length', () => {
    expect(addMonthsAnchored('2025-01-31', 1, 31, 'gregorian')).toBe('2025-02-28');
    expect(addMonthsAnchored('2025-02-28', 1, 31, 'gregorian')).toBe('2025-03-31');
    const esf = fromParts(1403, 11, 30, 'jalali')!;
    expect(isoToJalali(addMonthsAnchored(esf, 1, 30, 'jalali'))).toEqual({ jy: 1403, jm: 12, jd: 30 });
    const bahman1404 = fromParts(1404, 11, 30, 'jalali')!;
    expect(isoToJalali(addMonthsAnchored(bahman1404, 1, 30, 'jalali'))).toEqual({ jy: 1404, jm: 12, jd: 29 });
  });
});
