import { useApp } from '../hooks/app';
import { formatAmountInput, parseAmount, type AmountResult } from '../lib/money';
import { DatePicker, Select, type SelectOption } from './Picker';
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
        placeholder={placeholder ?? ''}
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
 * Date input: in-app calendar (Jalali in Persian mode, Gregorian in English mode) – see Picker.tsx.
 * onChange receives an ISO date, or '' when an optional field is cleared (impossible dates can't be picked).
 */
export function DateInput({ value, onChange, optional, id }: { value: string; onChange: (iso: string | null) => void; optional?: boolean; id?: string }) {
  return <DatePicker id={id} value={value} onChange={onChange} optional={optional} />;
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
  const options: SelectOption[] = [];
  if (allowAll) options.push({ value: '', label: t('all') });
  else if (!value) options.push({ value: '', label: '—' });
  for (const a of accounts) {
    const bal = balances.get(a.id) ?? 0;
    options.push({ value: a.id, label: a.name, color: a.color, meta: <><bdi dir="ltr">{num(bal)}</bdi> {unit}</>, metaClass: bal < 0 ? 'exp' : '' });
  }
  return <Select id={id} value={value} onChange={onChange} options={options} />;
}

/** Category options for a Select (emoji icon + name), optionally led by «همه». */
export function categoryOptions(categories: Category[], catName: (c?: Category) => string, all?: string): SelectOption[] {
  const out: SelectOption[] = all ? [{ value: '', label: all }] : [];
  for (const c of categories) out.push({ value: c.id, label: catName(c), icon: c.icon });
  return out;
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
