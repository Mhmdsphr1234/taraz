import { describe, expect, it } from 'vitest';
import { clampYear, gridMove, matches, monthGrid, moveIndex, normalizeSearch, placePopover, typeAhead, weekOrder } from '../src/lib/picker';
import { jalaliMonthLength } from '../src/lib/jalali';
import { weekday } from '../src/lib/dates';

describe('date picker month grid', () => {
  it('Jalali month lengths and leap years (Esfand 30 in 1403, 29 in 1404)', () => {
    const inMonth = (y: number, m: number) => monthGrid(y, m, 'jalali', 6).filter((c) => c.inMonth);
    expect(inMonth(1403, 12)).toHaveLength(30);
    expect(inMonth(1404, 12)).toHaveLength(29);
    expect(inMonth(1408, 12)).toHaveLength(30);
    expect(inMonth(1404, 1)).toHaveLength(31);
    expect(inMonth(1404, 7)).toHaveLength(30);
    for (let y = 1395; y <= 1415; y += 1) for (let m = 1; m <= 12; m += 1) expect(inMonth(y, m)).toHaveLength(jalaliMonthLength(y, m));
  });
  it('always 42 consecutive days, week starting Saturday (fa) / Monday (en)', () => {
    const g = monthGrid(1404, 9, 'jalali', 6);
    expect(g).toHaveLength(42);
    expect(weekday(g[0].iso)).toBe(6);
    expect(g.find((c) => c.inMonth)!.iso).toBe('2025-11-22'); // 1 Azar 1404
    const e = monthGrid(2026, 2, 'gregorian', 1);
    expect(weekday(e[0].iso)).toBe(1);
    expect(e.filter((c) => c.inMonth)).toHaveLength(28);
    expect(monthGrid(2028, 2, 'gregorian', 1).filter((c) => c.inMonth)).toHaveLength(29);
    expect(weekOrder(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
  });
  it('keyboard moves follow the visual direction (RTL: ArrowLeft = next day)', () => {
    const o = { rtl: true, cal: 'jalali' as const, weekStart: 6 };
    expect(gridMove('2025-11-22', 'ArrowLeft', o)).toBe('2025-11-23');
    expect(gridMove('2025-11-22', 'ArrowRight', o)).toBe('2025-11-21');
    expect(gridMove('2025-11-22', 'ArrowRight', { ...o, rtl: false })).toBe('2025-11-23');
    expect(gridMove('2025-11-22', 'ArrowDown', o)).toBe('2025-11-29');
    expect(gridMove('2025-11-22', 'Home', o)).toBe('2025-11-22'); // a Saturday
    expect(gridMove('2025-11-22', 'End', o)).toBe('2025-11-28');
    // 30 Bahman 1403 + 1 month → 29 Esfand? no: 1403 is leap, Esfand has 30 → 30 Esfand 1403
    expect(gridMove('2025-02-18', 'PageDown', o)).toBe('2025-03-20');
    expect(gridMove('2025-02-18', 'PageDown', { ...o, shift: true })).toBe('2026-02-19');
    expect(gridMove('2025-11-22', 'x', o)).toBeNull();
    expect(clampYear(1200, 'jalali')).toBe(1300);
  });
});

describe('select list helpers', () => {
  it('moves through a list without wrapping', () => {
    expect(moveIndex(5, 0, 'ArrowDown')).toBe(1);
    expect(moveIndex(5, 4, 'ArrowDown')).toBe(4);
    expect(moveIndex(5, 0, 'ArrowUp')).toBe(0);
    expect(moveIndex(5, 2, 'End')).toBe(4);
    expect(moveIndex(5, 2, 'Home')).toBe(0);
    expect(moveIndex(20, 2, 'PageDown')).toBe(8);
    expect(moveIndex(0, 0, 'ArrowDown')).toBe(-1);
  });
  it('type-ahead: prefix, repeated letter cycles, ignores leading emoji', () => {
    const labels = ['همه', '🍔 خوراک', '🚕 حمل و نقل', '🏠 خانه', 'Hello', 'help'];
    expect(typeAhead(labels, 'خ', 0)).toBe(1);
    expect(typeAhead(labels, 'خ', 1)).toBe(3);
    expect(typeAhead(labels, 'خخ', 3)).toBe(1);
    expect(typeAhead(labels, 'حم', 0)).toBe(2);
    expect(typeAhead(labels, 'hel', 0)).toBe(4);
    expect(typeAhead(labels, 'help', 0)).toBe(5);
    expect(typeAhead(labels, 'z', 0)).toBe(-1);
  });
  it('search ignores Arabic/Persian letter forms, digits and ZWNJ', () => {
    expect(normalizeSearch('كارت ملي ۱۲')).toBe('کارت ملی 12');
    expect(matches('تراکنش‌ها', 'تراکنشها')).toBe(true);
    expect(matches('کارت ملت', 'ملت')).toBe(true);
    expect(matches('Cash', 'CA')).toBe(true);
    expect(matches('Cash', 'x')).toBe(false);
  });
  it('places the popover below, or above when there is no room, inside a 360px screen', () => {
    const down = placePopover({ top: 100, bottom: 144, left: 20, right: 340, width: 320 }, { w: 360, h: 780 }, { want: 360, minWidth: 220, rtl: true });
    expect(down.down).toBe(true);
    expect(down.top).toBe(150);
    expect(down.left).toBeGreaterThanOrEqual(8);
    expect(down.left + down.width).toBeLessThanOrEqual(352);
    const up = placePopover({ top: 600, bottom: 644, left: 20, right: 100, width: 80 }, { w: 360, h: 780 }, { want: 360, minWidth: 312, rtl: false });
    expect(up.down).toBe(false);
    expect(up.width).toBe(312);
    expect(up.left + up.width).toBeLessThanOrEqual(352);
  });
});
