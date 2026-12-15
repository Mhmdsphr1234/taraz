// In-app Select and date picker (1.5.1): replace the native <select>/<input type=date>, whose Android WebView
// dialog looked foreign to the app. Phones (< 640px) get a bottom sheet, wider screens an anchored popover.
// Performance: no dependency, enter animations are transform/opacity only (CSS), backdrop-filter only in the
// «شفاف و بلر» bubble style (html[data-backdrop='on']) on the small desktop popover, never the scrim or phone sheet.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useAppOptional } from '../hooks/app';
import { translate, type I18nKey } from '../lib/i18n';
import { calOf, monthName, parts, shiftMonth, todayIso, weekStartOf, weekdayName } from '../lib/dates';
import { formatDate } from '../lib/format';
import { pushLayer } from '../lib/layers';
import { clampYear, gridMove, matches, monthGrid, moveIndex, placePopover, typeAhead, weekOrder, YEAR_RANGE } from '../lib/picker';
import type { Lang } from '../lib/types';

/** App strings/format when inside the provider; plain fallbacks otherwise (unit tests). */
function usePickerEnv() {
  const app = useAppOptional();
  const lang: Lang = app?.lang ?? (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'fa');
  return {
    lang,
    rtl: lang === 'fa',
    t: (k: I18nKey) => (app ? app.t(k) : translate(lang, k)),
    digits: app?.digits ?? ((s: string | number) => String(s)),
    today: app?.today ?? todayIso(),
    fmt: app?.date ?? ((iso: string) => formatDate(iso, { lang, digits: 'latin', dateStyle: 'long' }))
  };
}

const isNarrow = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 639px)').matches;

/** The text of the surrounding <Field> label, used as the sheet title. */
function labelOf(el: HTMLElement | null): string {
  const span = el?.closest('label')?.querySelector(':scope > span');
  return span?.textContent?.trim() ?? '';
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
const stop = (e: SyntheticEvent) => e.stopPropagation();

function Popup({ anchor, sheet, title, onClose, want, minWidth, className = '', children }: { anchor: RefObject<HTMLElement | null>; sheet: boolean; title: string; onClose: () => void; want: number; minWidth: number; className?: string; children: ReactNode }) {
  const env = usePickerEnv();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // measured during render (the trigger is already mounted) so the popover is visible and focusable at once
  const measure = () => {
    const a = anchor.current;
    return a ? placePopover(a.getBoundingClientRect(), { w: window.innerWidth, h: window.innerHeight }, { want, minWidth, rtl: env.rtl }) : null;
  };
  const [pos, setPos] = useState(() => (sheet ? null : measure()));

  useLayoutEffect(() => {
    if (sheet) return;
    const place = () => setPos(measure());
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet]);

  useEffect(() => {
    const el = box.current!;
    const trigger = anchor.current;
    const pop = pushLayer(() => close.current());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // handled here so an open sheet (Modal) under the menu stays open
        e.preventDefault();
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab') {
        const f = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (i <= 0 ? f[f.length - 1] : f[i - 1]) : i < 0 || i === f.length - 1 ? f[0] : f[i + 1];
        e.preventDefault();
        next.focus();
      }
    };
    el.addEventListener('keydown', onKey);
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true });
    return () => {
      pop();
      el.removeEventListener('keydown', onKey);
      if (trigger && document.contains(trigger)) trigger.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = sheet ? undefined : pos ? { left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.width, maxHeight: pos.maxHeight, transformOrigin: pos.down ? 'top center' : 'bottom center' } : undefined;
  return createPortal(
    <div
      className={sheet ? 'pk-scrim' : 'pk-layer'}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) { e.preventDefault(); onClose(); }
      }}
      onWheel={sheet ? undefined : (e) => e.target === e.currentTarget && onClose()}
      onClick={stop}
      onMouseDown={stop}
      onKeyDown={stop}
    >
      <div ref={box} className={`pk ${sheet ? 'pk-sheet' : 'pk-pop'} ${className}`} role="dialog" aria-modal="true" aria-label={title || undefined} tabIndex={-1} style={style}>
        {sheet && (
          <>
            <div className="grabber" />
            <div className="pk-h chrome">
              <h2>{title}</h2>
              <button type="button" className="btn btn-icon bub" onClick={onClose} aria-label={env.t('close')}><X size={19} /></button>
            </div>
          </>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}

// ---------------------------------------------------------------- Select

export interface SelectOption {
  value: string;
  label: string;
  /** emoji or small node shown before the label (categories, account types) */
  icon?: ReactNode;
  /** colour dot (accounts/cards) */
  color?: string;
  /** secondary text at the end (e.g. card balance) */
  meta?: ReactNode;
  metaClass?: string;
}

export function Select({ value, onChange, options, id, ariaLabel, title, placeholder = '—', searchable, className = '' }: { value: string; onChange: (v: string) => void; options: SelectOption[]; id?: string; ariaLabel?: string; title?: string; placeholder?: string; searchable?: boolean; className?: string }) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<null | { sheet: boolean; title: string }>(null);
  const cur = options.find((o) => o.value === value);
  const show = () => setOpen({ sheet: isNarrow(), title: title ?? ariaLabel ?? labelOf(btn.current) });
  const onKey = (e: RKeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); }
  };
  return (
    <>
      <button ref={btn} type="button" id={id} className={`select pk-trigger ${className}`} aria-haspopup="listbox" aria-expanded={!!open} aria-label={ariaLabel} onClick={() => (open ? setOpen(null) : show())} onKeyDown={onKey}>
        {cur?.color && <i className="pk-dot" style={{ background: cur.color }} aria-hidden="true" />}
        {cur?.icon != null && <span className="pk-tico" aria-hidden="true">{cur.icon}</span>}
        <span className="pk-val">{cur ? cur.label : placeholder}</span>
        {cur?.meta != null && <span className={`pk-tmeta ${cur.metaClass ?? ''}`}>{cur.meta}</span>}
      </button>
      {open && (
        <Popup anchor={btn} sheet={open.sheet} title={open.title} onClose={() => setOpen(null)} want={360} minWidth={220}>
          <OptionList
            options={options}
            value={value}
            sheet={open.sheet}
            label={open.title}
            searchable={searchable ?? options.length > 8}
            onPick={(v) => { setOpen(null); if (v !== value) onChange(v); }}
          />
        </Popup>
      )}
    </>
  );
}

function OptionList({ options, value, searchable, sheet, label, onPick }: { options: SelectOption[]; value: string; searchable: boolean; sheet: boolean; label: string; onPick: (v: string) => void }) {
  const env = usePickerEnv();
  const id = useId();
  const ul = useRef<HTMLUListElement>(null);
  const [q, setQ] = useState('');
  const list = useMemo(() => (q ? options.filter((o) => matches(o.label, q)) : options), [options, q]);
  const [act, setAct] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const first = useRef(true);
  const buf = useRef({ s: '', t: 0 });

  // keep the active option visible (manual scroll: never scrolls anything outside the list)
  useLayoutEffect(() => {
    const box = ul.current;
    const el = box?.querySelector<HTMLElement>(`[data-i="${act}"]`);
    if (!box || !el) return;
    const top = el.offsetTop - box.offsetTop;
    if (first.current) box.scrollTop = Math.max(0, top - (box.clientHeight - el.offsetHeight) / 2);
    else if (top < box.scrollTop) box.scrollTop = top;
    else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight;
    first.current = false;
  }, [act, list]);

  const onKey = (e: RKeyboardEvent, inSearch: boolean) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key) || (!inSearch && (e.key === 'Home' || e.key === 'End'))) {
      e.preventDefault();
      setAct(moveIndex(list.length, act, e.key));
      return;
    }
    const now = Date.now();
    const typing = now - buf.current.t < 700 && buf.current.s !== '';
    if (e.key === 'Enter' || (e.key === ' ' && !inSearch && !typing)) {
      e.preventDefault();
      const o = list[act];
      if (o) onPick(o.value);
      return;
    }
    if (!inSearch && !searchable && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      buf.current = { s: (typing ? buf.current.s : '') + e.key, t: now };
      const i = typeAhead(list.map((o) => o.label), buf.current.s, act);
      if (i >= 0) setAct(i);
    }
  };

  return (
    <>
      {searchable && (
        <label className="pk-search">
          <Search size={17} className="muted flex-none" aria-hidden="true" />
          <input
            type="search"
            value={q}
            placeholder={env.t('pick_search')}
            aria-label={env.t('pick_search')}
            aria-controls={id}
            aria-activedescendant={list[act] ? `${id}-${act}` : undefined}
            autoComplete="off"
            enterKeyHint="done"
            data-autofocus={!sheet || undefined}
            onChange={(e) => { setQ(e.target.value); setAct(0); }}
            onKeyDown={(e) => onKey(e, true)}
          />
        </label>
      )}
      <ul
        ref={ul}
        id={id}
        role="listbox"
        aria-label={label || undefined}
        className="pk-list"
        tabIndex={0}
        aria-activedescendant={list[act] ? `${id}-${act}` : undefined}
        data-autofocus={!searchable || sheet || undefined}
        onKeyDown={(e) => onKey(e, false)}
      >
        {list.map((o, i) => (
          <li
            key={o.value}
            id={`${id}-${i}`}
            data-i={i}
            role="option"
            aria-selected={o.value === value}
            className={`pk-opt ${i === act ? 'act' : ''}`}
            onClick={() => onPick(o.value)}
            onPointerMove={(e) => e.pointerType === 'mouse' && i !== act && setAct(i)}
          >
            {o.color && <i className="pk-dot" style={{ background: o.color }} aria-hidden="true" />}
            {o.icon != null && <span className="pk-ico" aria-hidden="true">{o.icon}</span>}
            <span className="pk-lbl">{o.label}</span>
            {o.meta != null && <span className={`pk-meta ${o.metaClass ?? ''}`}>{o.meta}</span>}
            <Check className="pk-chk" size={18} strokeWidth={2.4} aria-hidden="true" />
          </li>
        ))}
        {!list.length && <li className="pk-empty" role="presentation">{env.t('pick_none')}</li>}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------- date picker

/**
 * Date field: Jalali calendar in Persian mode (week starts Saturday), Gregorian in English (Monday).
 * onChange receives an ISO date or '' when an optional field is cleared — the stored format is unchanged.
 */
export function DatePicker({ value, onChange, optional, id, ariaLabel }: { value: string; onChange: (iso: string) => void; optional?: boolean; id?: string; ariaLabel?: string }) {
  const env = usePickerEnv();
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<null | { sheet: boolean; title: string }>(null);
  const show = () => setOpen({ sheet: isNarrow(), title: ariaLabel ?? (labelOf(btn.current) || env.t('pick_date')) });
  const close = () => setOpen(null);
  return (
    <>
      <button
        ref={btn}
        type="button"
        id={id}
        className="select pk-trigger pk-date"
        aria-haspopup="dialog"
        aria-expanded={!!open}
        aria-label={ariaLabel}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); show(); } }}
      >
        <span className="pk-val">{value ? env.fmt(value) : '—'}</span>
        <CalendarDays size={18} className="pk-cal" aria-hidden="true" />
      </button>
      {open && (
        <Popup anchor={btn} sheet={open.sheet} title={open.title} onClose={close} want={420} minWidth={312} className="pk-dp">
          <CalendarPanel
            value={value}
            onPick={(iso) => { close(); if (iso !== value) onChange(iso); }}
            onClear={optional && value ? () => { close(); onChange(''); } : undefined}
          />
        </Popup>
      )}
    </>
  );
}

type View = 'days' | 'months' | 'years';

function CalendarPanel({ value, onPick, onClear }: { value: string; onPick: (iso: string) => void; onClear?: () => void }) {
  const env = usePickerEnv();
  const cal = calOf(env.lang);
  const ws = weekStartOf(env.lang);
  const [lo, hi] = YEAR_RANGE[cal];
  const start = parts(value || env.today, cal);
  const [focus, setFocus] = useState(value || env.today);
  const [cursor, setCursor] = useState({ y: clampYear(start.y, cal), m: start.m });
  const [view, setView] = useState<View>('days');
  const [yearPage, setYearPage] = useState(() => Math.max(lo, Math.min(hi - 19, start.y - 9)));
  const grid = useRef<HTMLDivElement>(null);
  const kbd = useRef(false);
  const cells = useMemo(() => monthGrid(cursor.y, cursor.m, cal, ws), [cursor.y, cursor.m, cal, ws]);
  const tabIso = cells.some((c) => c.inMonth && c.iso === focus) ? focus : cells.find((c) => c.inMonth && c.iso === value)?.iso ?? cells.find((c) => c.inMonth && c.iso === env.today)?.iso ?? cells.find((c) => c.inMonth)?.iso;

  useEffect(() => {
    if (!kbd.current) return;
    kbd.current = false;
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [focus, cursor]);

  const goMonth = (n: number) => {
    const s = shiftMonth(cursor.y, cursor.m, n);
    if (s.y < lo || s.y > hi) return;
    setCursor(s);
  };
  const prev = () => (view === 'days' ? goMonth(-1) : view === 'months' ? setCursor({ y: Math.max(lo, cursor.y - 1), m: cursor.m }) : setYearPage(Math.max(lo, yearPage - 20)));
  const next = () => (view === 'days' ? goMonth(1) : view === 'months' ? setCursor({ y: Math.min(hi, cursor.y + 1), m: cursor.m }) : setYearPage(Math.min(hi - 19, yearPage + 20)));
  const onGridKey = (e: RKeyboardEvent) => {
    if (!tabIso) return;
    const n = gridMove(tabIso, e.key, { rtl: env.rtl, cal, weekStart: ws, shift: e.shiftKey });
    if (!n) return;
    e.preventDefault();
    kbd.current = true;
    const p = parts(n, cal);
    setFocus(n);
    setCursor({ y: p.y, m: p.m });
  };
  const d = env.digits;
  const title = view === 'days' ? `${monthName(cursor.m, env.lang)} ${d(cursor.y)}` : view === 'months' ? d(cursor.y) : `${d(yearPage)} – ${d(yearPage + 19)}`;
  const PrevIcon = env.rtl ? ChevronRight : ChevronLeft;
  const NextIcon = env.rtl ? ChevronLeft : ChevronRight;
  const rows = Array.from({ length: 6 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
  const valueP = value ? parts(value, cal) : null;

  return (
    <div className="dp">
      <div className="dp-h chrome">
        <button type="button" className="dp-nav" onClick={prev} aria-label={env.t(view === 'years' ? 'prev_years' : 'prev_month')}><PrevIcon size={20} /></button>
        <button type="button" className="dp-title" onClick={() => setView(view === 'days' ? 'months' : view === 'months' ? 'years' : 'days')} aria-label={`${title} – ${env.t('choose_month_year')}`} aria-expanded={view !== 'days'}>
          <bdi>{title}</bdi>
          <ChevronDown size={16} className={`dp-caret ${view !== 'days' ? 'up' : ''}`} aria-hidden="true" />
        </button>
        <button type="button" className="dp-nav" onClick={next} aria-label={env.t(view === 'years' ? 'next_years' : 'next_month')}><NextIcon size={20} /></button>
      </div>

      {view === 'days' && (
        <div className="dp-body" role="grid" aria-label={title} ref={grid} onKeyDown={onGridKey}>
          <div className="dp-wd" role="row">
            {weekOrder(ws).map((w) => <span key={w} role="columnheader" aria-label={weekdayName(w, env.lang)}>{weekdayName(w, env.lang, true)}</span>)}
          </div>
          {rows.map((row, r) => (
            <div className="dp-row" role="row" key={r}>
              {row.map((c) => {
                const sel = c.iso === value;
                const today = c.iso === env.today;
                return (
                  <button
                    type="button"
                    role="gridcell"
                    key={c.iso}
                    tabIndex={c.iso === tabIso ? 0 : -1}
                    data-autofocus={c.iso === tabIso || undefined}
                    data-iso={c.iso}
                    aria-selected={sel}
                    aria-current={today ? 'date' : undefined}
                    aria-label={env.fmt(c.iso)}
                    className={`dp-d ${c.inMonth ? '' : 'out'} ${sel ? 'sel' : ''} ${today ? 'today' : ''}`}
                    onClick={() => onPick(c.iso)}
                  >
                    {d(c.d)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {view === 'months' && (
        <div className="dp-mgrid">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const on = m === cursor.m;
            return (
              <button type="button" key={m} data-autofocus={on || undefined} className={`dp-cell ${on ? 'on' : ''} ${valueP && valueP.y === cursor.y && valueP.m === m ? 'sel' : ''}`} aria-pressed={on} onClick={() => { setCursor({ y: cursor.y, m }); setView('days'); }}>
                {monthName(m, env.lang, true)}
              </button>
            );
          })}
        </div>
      )}

      {view === 'years' && (
        <div className="dp-mgrid dp-ygrid">
          {Array.from({ length: 20 }, (_, i) => yearPage + i).filter((y) => y <= hi).map((y) => {
            const on = y === cursor.y;
            return (
              <button type="button" key={y} className={`dp-cell ${on ? 'on' : ''} ${valueP?.y === y ? 'sel' : ''}`} aria-pressed={on} onClick={() => { setCursor({ y, m: cursor.m }); setView('months'); }}>
                {d(y)}
              </button>
            );
          })}
        </div>
      )}

      <div className="dp-f chrome">
        <button type="button" className="btn btn-sm dp-today" onClick={() => onPick(env.today)}>{env.t('today')}</button>
        {onClear && <button type="button" className="btn btn-sm dp-clear" onClick={onClear}>{env.t('pick_clear')}</button>}
      </div>
    </div>
  );
}
