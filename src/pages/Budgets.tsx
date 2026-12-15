import { useState } from 'react';
import { Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, Empty, Field, Modal, Money, PageHeader, Segmented, ToggleRow } from '../components/ui';
import { Ring } from '../components/charts';
import { AmountInput, DateInput, parseAmount } from '../components/inputs';
import { budgetStatus } from '../lib/budget';
import { monthRange } from '../lib/dates';
import { db } from '../db/db';
import { deleteBudget, saveBudget } from '../db/repo';
import type { Budget, BudgetPeriod } from '../lib/types';
import type { I18nKey } from '../lib/i18n';

export default function Budgets() {
  const { t, data, today, cal, weekStart, date, digits, catById, catName, confirm, toast, errorToast } = useApp();
  const [edit, setEdit] = useState<Partial<Budget> | null>(null);
  return (
    <>
      <PageHeader title={t('nav_budgets')}>
        <button type="button" className="btn btn-primary" onClick={() => setEdit({})}><Plus size={18} /> {t('new_budget')}</button>
      </PageHeader>
      {!data.budgets.length && <Card><Empty /></Card>}
      <div className="grid-auto">
        {data.budgets.map((b) => {
          const s = budgetStatus(b, data.txns, today, { cal, weekStart });
          const color = s.state === 'over' ? 'var(--exp)' : s.state === 'near' ? 'var(--warn)' : 'var(--inc)';
          return (
            <Card key={b.id}>
              <div className="flex items-start gap-2 mb-1">
                <div className="flex-1 min-w-0">
                  <b className="block text-[16px] truncate">{b.name}</b>
                  <small className="muted">
                    {t(b.period === 'weekly' ? 'weekly' : b.period === 'monthly' ? 'monthly' : 'custom_range')} · {date(s.start)} – {date(s.end)}
                  </small>
                </div>
                <span className={`badge ${s.state === 'over' ? 'bad' : s.state === 'near' ? 'warn' : s.state === 'ok' ? 'good' : ''}`}>
                  {s.state !== 'ok' && s.state !== 'inactive' && <TriangleAlert size={12} />}
                  {t(s.state === 'over' ? 'budget_over' : s.state === 'near' ? 'budget_near' : s.state === 'ok' ? 'budget_ok' : 'budget_inactive')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1 my-2">
                {b.categoryIds.map((id) => {
                  const c = catById.get(id);
                  return <span key={id} className="badge">{c?.icon} {catName(c)}</span>;
                })}
              </div>
              <div className="flex items-center gap-3 my-3">
                <span className="bring flex-none"><Ring ratio={s.ratio} color={color} size={64} stroke={6}><bdi dir="ltr" style={{ color }}>{digits(Math.round(Math.min(s.ratio, 9.99) * 100))}%</bdi></Ring></span>
                <div className="min-w-0 flex-1">
                  <Money value={s.spent} className="text-[20px] font-bold block" />
                  <span className="muted text-[13px]">{t('of')} <Money value={s.limit} /></span>
                </div>
              </div>
              <div className="flex justify-between text-[13px] mt-2 gap-2 flex-wrap">
                <span>{s.remaining >= 0 ? t('remaining') : t('over_by')}: <Money value={Math.abs(s.remaining)} className={s.remaining < 0 ? 'exp font-bold' : 'font-bold'} /></span>
                {b.rollover && <span className="muted">{t('carry')}: <Money value={s.carry} /></span>}
              </div>
              <div className="flex gap-2 mt-3">
                <button type="button" className="btn btn-sm" onClick={() => setEdit(b)}><Pencil size={15} />{t('edit')}</button>
                <button type="button" className="btn btn-sm btn-danger" onClick={async () => {
                  if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
                  try { await deleteBudget(db, b.id); toast(t('deleted')); } catch (e) { errorToast(e); }
                }}><Trash2 size={15} />{t('delete')}</button>
              </div>
            </Card>
          );
        })}
      </div>
      {edit && <BudgetForm initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function BudgetForm({ initial, onClose }: { initial: Partial<Budget>; onClose: () => void }) {
  const { t, data, num, today, cal, catName, toast } = useApp();
  const exp = data.categories.filter((c) => c.kind === 'expense');
  const [name, setName] = useState(initial.name ?? '');
  const [amount, setAmount] = useState(initial.amount ? num(initial.amount) : '');
  const [period, setPeriod] = useState<BudgetPeriod>(initial.period ?? 'monthly');
  const [cats, setCats] = useState<string[]>(initial.categoryIds ?? []);
  const [start, setStart] = useState<string | null>(initial.startDate ?? monthRange(today, cal)[0]);
  const [end, setEnd] = useState<string | null>(initial.endDate || monthRange(today, cal)[1]);
  const [rollover, setRollover] = useState(initial.rollover ?? false);
  const [err, setErr] = useState('');
  const toggle = (id: string) => setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const save = async () => {
    const a = parseAmount(amount);
    if (!a.ok) return setErr(t(('err_amount_' + a.error) as I18nKey));
    if (!start || (period === 'custom' && !end)) return setErr(t('err_date'));
    try {
      await saveBudget(db, { id: initial.id, name: name || cats.map((id) => catName(data.categories.find((c) => c.id === id))).join('، '), amount: a.value, categoryIds: cats, period, startDate: start, endDate: period === 'custom' ? end! : '', rollover });
      toast(t('saved'));
      onClose();
    } catch (e) {
      setErr(t(((e as { code?: string }).code ?? 'err_generic') as I18nKey));
    }
  };
  return (
    <Modal title={initial.id ? t('edit_budget') : t('new_budget')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <Field label={t('choose_categories')}>
        <div className="flex flex-wrap gap-1.5">
          {exp.map((c) => (
            <button type="button" key={c.id} className={`chip ${cats.includes(c.id) ? 'on' : ''}`} onClick={() => toggle(c.id)} aria-pressed={cats.includes(c.id)}>
              {c.icon} {catName(c)}
            </button>
          ))}
        </div>
      </Field>
      <Field label={`${t('name')} (${t('optional')})`}><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
      <Field label={t('budget_limit')}><AmountInput value={amount} onChange={setAmount} /></Field>
      <Field label={t('period')}>
        <Segmented<BudgetPeriod> value={period} onChange={setPeriod} options={[{ value: 'weekly', label: t('weekly') }, { value: 'monthly', label: t('monthly') }, { value: 'custom', label: t('custom_range') }]} />
      </Field>
      <Field label={t('start_date')}><DateInput value={start ?? ''} onChange={setStart} /></Field>
      {period === 'custom' && <Field label={t('end_date')}><DateInput value={end ?? ''} onChange={setEnd} /></Field>}
      {period !== 'custom' && <ToggleRow label={t('rollover')} hint={t('rollover_hint')} on={rollover} onChange={setRollover} />}
      <p className="err">{err}</p>
    </Modal>
  );
}
