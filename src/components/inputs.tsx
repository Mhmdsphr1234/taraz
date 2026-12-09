import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../hooks/app';
import { formatAmountInput, parseAmount, type AmountResult } from '../lib/money';
import { fromParts, monthName, parts } from '../lib/dates';
import { ACCOUNT_COLORS, CATEGORY_ICONS } from '../lib/defaults';
import type { Account, Category } from '../lib/types';

/** Money input: accepts fa/ar/en digits, shows live thousands separators, integers only. */
export function AmountInput({ value, onChange, id, autoFocus, big = true, placeholder }: { value: string; onChange: (raw: string) => void; id?: string; autoFocus?: boolean; big?: boolean; placeholder?: string }) {
  const { nf, unit } = useApp();
  return (
    <div className="relative">
      <input
        id={id}
        className={`input ${big ? 'input-amount' : ''}`}
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        style={nf.lang === 'fa' ? { paddingLeft: 64, textAlign: 'right' } : { paddingRight: 64, textAlign: 'left' }}
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder ?? (nf.lang === 'fa' ? '۰' : '0')}
        onChange={(e) => onChange(formatAmountInput(e.target.value, nf))}
      />
      <span className="muted absolute top-1/2 -translate-y-1/2 text-[13px] pointer-events-none" style={nf.lang === 'fa' ? { left: 14 } : { right: 14 }}>
        {unit}
      </span>
    </div>
  );
}

export function amountError(r: AmountResult): string | null {
  return r.ok ? null : 'err_amount_' + r.error;
}

export { parseAmount };

/**
 * Date input. Persian mode: three selects (day, Jalali month name, year) with round-trip validation.
 * English mode: native Gregorian date input. onChange receives ISO, '' (empty) or null (invalid).
 */
export function DateInput({ value, onChange, optional, id }: { value: string; onChange: (iso: string | null) => void; optional?: boolean; id?: string }) {
  const { lang, today, digits, t } = useApp();
  const init = value ? parts(value, 'jalali') : null;
  const [d, setD] = useState(init ? String(init.d) : '');
  const [m, setM] = useState(init ? String(init.m) : '');
  const [y, setY] = useState(init ? String(init.y) : '');
  useEffect(() => {
    if (lang !== 'fa') return;
    const p = value ? parts(value, 'jalali') : null;
    const cur = d && m && y ? fromParts(+y, +m, +d, 'jalali') : '';
    if (value && cur !== value && p) { setD(String(p.d)); setM(String(p.m)); setY(String(p.y)); }
    if (!value && optional && cur) { setD(''); setM(''); setY(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, lang]);
  const ty = parts(today, 'jalali').y;
  const years = useMemo(() => {
    const out: number[] = [];
    const lo = Math.min(ty - 15, y ? +y : ty);
    const hi = Math.max(ty + 6, y ? +y : ty);
    for (let i = hi; i >= lo; i -= 1) out.push(i);
    return out;
  }, [ty, y]);
  if (lang !== 'fa') {
    return (
      <input id={id} type="date" className="input" value={value} onChange={(e) => onChange(e.target.value || (optional ? '' : null))} />
    );
  }
  const emit = (nd: string, nm: string, ny: string) => {
    setD(nd); setM(nm); setY(ny);
    if (!nd && !nm && !ny) return onChange('');
    if (!nd || !nm || !ny) return onChange(null);
    onChange(fromParts(+ny, +nm, +nd, 'jalali'));
  };
  return (
    <div className="date3" id={id}>
      <select className="select" aria-label={t('day')} value={d} onChange={(e) => emit(e.target.value, m, y)}>
        {(optional || !d) && <option value="">—</option>}
        {Array.from({ length: 31 }, (_, i) => (
          <option key={i} value={i + 1}>{digits(i + 1)}</option>
        ))}
      </select>
      <select className="select" aria-label={t('month')} value={m} onChange={(e) => emit(d, e.target.value, y)}>
        {(optional || !m) && <option value="">—</option>}
        {Array.from({ length: 12 }, (_, i) => (
          <option key={i} value={i + 1}>{monthName(i + 1, 'fa')}</option>
        ))}
      </select>
      <select className="select" aria-label={t('year')} value={y} onChange={(e) => emit(d, m, e.target.value)}>
        {(optional || !y) && <option value="">—</option>}
        {years.map((yy) => (
          <option key={yy} value={yy}>{digits(yy)}</option>
        ))}
      </select>
    </div>
  );
}

export function ColorSwatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { t } = useApp();
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('color')}>
      {ACCOUNT_COLORS.map((c) => (
        <button
          type="button"
          key={c}
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className="w-9 h-9 rounded-full border-2"
          style={{ background: c, borderColor: value === c ? 'var(--tx)' : 'transparent' }}
        />
      ))}
    </div>
  );
}

export function IconPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { t } = useApp();
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('icon')}>
      {CATEGORY_ICONS.map((c) => (
        <button type="button" key={c} role="radio" aria-checked={value === c} onClick={() => onChange(c)} className={`chip !px-2 !min-h-[40px] w-11 justify-center text-[19px] ${value === c ? 'on' : ''}`}>
          {c}
        </button>
      ))}
    </div>
  );
}

export function AccountSelect({ value, onChange, accounts, id, allowAll }: { value: string; onChange: (v: string) => void; accounts: Account[]; id?: string; allowAll?: boolean }) {
  const { t, num, balances, unit } = useApp();
  return (
    <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      {allowAll && <option value="">{t('all')}</option>}
      {!allowAll && !value && <option value="">—</option>}
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name} · {num(balances.get(a.id) ?? 0)} {unit}
        </option>
      ))}
    </select>
  );
}

export function CategoryChips({ categories, value, onChange }: { categories: Category[]; value: string; onChange: (id: string) => void }) {
  const { catName } = useApp();
  return (
    <div className="flex flex-wrap gap-1.5">
      {categories.map((c) => (
        <button type="button" key={c.id} className={`chip ${value === c.id ? 'on' : ''}`} onClick={() => onChange(c.id)} style={value === c.id ? { borderColor: c.color } : undefined}>
          <span>{c.icon}</span>
          <span>{catName(c)}</span>
        </button>
      ))}
    </div>
  );
}
