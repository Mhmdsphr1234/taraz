// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DatePicker, Select, type SelectOption } from '../src/components/Picker';
import { closeTopLayer, openLayers } from '../src/lib/layers';
import { todayIso } from '../src/lib/dates';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  document.documentElement.lang = 'fa';
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
});

const render = (el: ReturnType<typeof createElement>) => act(() => root.render(el));
const key = (target: Element, k: string, extra: KeyboardEventInit = {}) => act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra })); });
const click = (el: Element) => act(() => { (el as HTMLElement).click(); });
const listbox = () => document.querySelector('[role="listbox"]') as HTMLElement | null;
const trigger = () => host.querySelector('button') as HTMLButtonElement;

const OPTS: SelectOption[] = [
  { value: '', label: 'همه' },
  { value: 'income', label: 'درآمد' },
  { value: 'expense', label: 'هزینه' },
  { value: 'transfer', label: 'انتقال' }
];

function Harness({ initial, options, onChange }: { initial: string; options: SelectOption[]; onChange: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return createElement(Select, { value: v, options, onChange: (x: string) => { setV(x); onChange(x); } });
}

describe('Select', () => {
  it('shows the selected label, opens a listbox with a checked option and round-trips the value', () => {
    const spy = vi.fn();
    render(createElement(Harness, { initial: 'expense', options: OPTS, onChange: spy }));
    expect(trigger().textContent).toBe('هزینه');
    click(trigger());
    const lb = listbox()!;
    expect(lb).not.toBeNull();
    expect(lb.querySelector('[aria-selected="true"]')!.textContent).toBe('هزینه');
    expect(document.activeElement).toBe(lb);
    click(lb.querySelectorAll('[role="option"]')[1]);
    expect(spy).toHaveBeenCalledWith('income');
    expect(listbox()).toBeNull();
    expect(trigger().textContent).toBe('درآمد');
    expect(document.activeElement).toBe(trigger());
  });
  it('keyboard: arrows, Enter, Escape, type-ahead; no change event when the same value is picked', () => {
    const spy = vi.fn();
    render(createElement(Harness, { initial: '', options: OPTS, onChange: spy }));
    key(trigger(), 'ArrowDown');
    let lb = listbox()!;
    key(lb, 'ArrowDown');
    key(lb, 'ArrowDown');
    expect(lb.getAttribute('aria-activedescendant')).toBe(lb.querySelectorAll('[role="option"]')[2].id);
    key(lb, 'Enter');
    expect(spy).toHaveBeenLastCalledWith('expense');
    click(trigger());
    lb = listbox()!;
    key(lb, 'ا'); // type-ahead → «انتقال»
    key(lb, 'Enter');
    expect(spy).toHaveBeenLastCalledWith('transfer');
    click(trigger());
    key(listbox()!, 'Escape');
    expect(listbox()).toBeNull();
    click(trigger());
    key(listbox()!, 'Enter'); // same value
    expect(spy).toHaveBeenCalledTimes(2);
  });
  it('Escape and the Android back stack close only the menu', () => {
    const outer = vi.fn();
    window.addEventListener('keydown', outer);
    render(createElement(Harness, { initial: '', options: OPTS, onChange: () => {} }));
    click(trigger());
    expect(openLayers()).toBe(1);
    key(listbox()!, 'Escape');
    expect(outer).not.toHaveBeenCalled();
    click(trigger());
    act(() => { expect(closeTopLayer()).toBe(true); });
    expect(listbox()).toBeNull();
    expect(openLayers()).toBe(0);
    window.removeEventListener('keydown', outer);
  });
  it('long lists get a search field that filters (Arabic ي/ك tolerant)', () => {
    const many: SelectOption[] = Array.from({ length: 12 }, (_, i) => ({ value: 'c' + i, label: i === 7 ? 'کافه' : 'دسته ' + i }));
    const spy = vi.fn();
    render(createElement(Harness, { initial: 'c0', options: many, onChange: spy }));
    click(trigger());
    const input = document.querySelector('.pk-search input') as HTMLInputElement;
    expect(input).not.toBeNull();
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(input, 'كافه');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(listbox()!.querySelectorAll('[role="option"]')).toHaveLength(1);
    key(input, 'Enter');
    expect(spy).toHaveBeenCalledWith('c7');
  });
  it('options show a colour dot and meta (card balance)', () => {
    render(createElement(Harness, { initial: 'a', options: [{ value: 'a', label: 'ملت', color: '#2ee59d', meta: '۱۰۰ تومان' }], onChange: () => {} }));
    expect(trigger().querySelector('.pk-dot')).not.toBeNull();
    click(trigger());
    expect(listbox()!.querySelector('.pk-meta')!.textContent).toBe('۱۰۰ تومان');
  });
});

function DateHarness({ initial, optional, onChange }: { initial: string; optional?: boolean; onChange: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return createElement(DatePicker, { value: v, optional, onChange: (x: string) => { setV(x); onChange(x); } });
}
const dayBtn = (iso: string) => document.querySelector(`[data-iso="${iso}"]`) as HTMLButtonElement;

describe('DatePicker', () => {
  it('Jalali grid: picking a day returns the same ISO format', () => {
    const spy = vi.fn();
    render(createElement(DateHarness, { initial: '2025-11-19', onChange: spy })); // 28 Aban 1404
    expect(trigger().textContent).toContain('28 آبان 1404');
    click(trigger());
    expect(document.querySelector('.dp-title')!.textContent).toContain('آبان 1404');
    expect(document.querySelectorAll('.dp-d:not(.out)')).toHaveLength(30);
    expect(dayBtn('2025-11-19').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(dayBtn('2025-11-19'));
    click(dayBtn('2025-11-21'));
    expect(spy).toHaveBeenCalledWith('2025-11-21');
    expect(trigger().textContent).toContain('30 آبان 1404');
  });
  it('Esfand of a non-leap year has 29 days; month navigation and keyboard (RTL)', () => {
    const spy = vi.fn();
    render(createElement(DateHarness, { initial: '2026-02-19', onChange: spy })); // 30 Bahman 1404
    click(trigger());
    click(document.querySelectorAll('.dp-nav')[1]); // next month → Esfand 1404
    expect(document.querySelector('.dp-title')!.textContent).toContain('اسفند 1404');
    expect(document.querySelectorAll('.dp-d:not(.out)')).toHaveLength(29);
    const grid = document.querySelector('[role="grid"]')!;
    key(grid, 'ArrowLeft'); // RTL: next day
    click(document.activeElement!);
    expect(spy).toHaveBeenCalledWith('2026-02-21');
  });
  it('month/year quick switch, «امروز» and clear on optional fields', () => {
    const spy = vi.fn();
    render(createElement(DateHarness, { initial: '', optional: true, onChange: spy }));
    expect(trigger().textContent).toContain('—');
    click(trigger());
    expect(document.querySelector('.dp-clear')).toBeNull();
    click(document.querySelector('.dp-today')!);
    expect(spy).toHaveBeenLastCalledWith(todayIso());
    click(trigger());
    click(document.querySelector('.dp-title')!); // months
    expect(document.querySelectorAll('.dp-cell')).toHaveLength(12);
    click(document.querySelector('.dp-title')!); // years
    expect(document.querySelectorAll('.dp-cell')).toHaveLength(20);
    click(document.querySelector('.dp-clear')!);
    expect(spy).toHaveBeenLastCalledWith('');
  });
  it('English mode: Gregorian, week starts Monday', () => {
    document.documentElement.lang = 'en';
    render(createElement(DateHarness, { initial: '2026-02-10', onChange: () => {} }));
    click(trigger());
    expect(document.querySelector('.dp-title')!.textContent).toContain('February 2026');
    expect(document.querySelectorAll('.dp-d:not(.out)')).toHaveLength(28);
    expect(document.querySelector('.dp-wd span')!.textContent).toBe('Mon');
  });
});
