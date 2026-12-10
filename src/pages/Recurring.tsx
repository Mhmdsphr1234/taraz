import { useState } from 'react';
import { ArrowLeftRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, Empty, Field, Modal, Money, PageHeader, Segmented, Switch } from '../components/ui';
import { AccountSelect, AmountInput, CategoryChips, DateInput, parseAmount } from '../components/inputs';
import { TxnRow } from '../components/TxnRow';
import { TxnDetails } from '../components/TxnForm';
import { db } from '../db/db';
import { deleteRecurring, postRecurringNow, saveRecurring, setRecurringEnabled } from '../db/repo';
import { projectDates } from '../lib/recurring';
import { addDays } from '../lib/dates';
import type { Frequency, Recurring as Rule, Txn, TxType } from '../lib/types';
import type { I18nKey } from '../lib/i18n';
import { sortTxns } from './Dashboard';
import { pickTransferPair } from '../lib/accounts';

export default function Recurring() {
  const { t, data, today, date, digits, catById, catName, accById, confirm, toast, errorToast } = useApp();
  const [edit, setEdit] = useState<Partial<Rule> | null>(null);
  const [hist, setHist] = useState<string | null>(null);
  const [open, setOpen] = useState<Txn | null>(null);
  const freqLabel = (r: Rule) => (r.interval > 1 || r.frequency === 'custom' ? `${t('every')} ${digits(r.interval)} ` : '') + t(('freq_' + r.frequency) as I18nKey);
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); toast(t('saved')); } catch (e) { errorToast(e); } };
  return (
    <>
      <PageHeader title={t('nav_recurring')}>
        <button type="button" className="btn btn-primary" onClick={() => setEdit({})}><Plus size={18} /> {t('new_recurring')}</button>
      </PageHeader>
      {!data.recurring.length && <Card><Empty /></Card>}
      <div className="grid-auto">
        {data.recurring.map((r) => {
          const c = catById.get(r.categoryId);
          const posted = data.txns.filter((x) => x.recurringId === r.id).sort(sortTxns);
          const due = r.enabled && r.nextDate <= today && (!r.endDate || r.nextDate <= r.endDate);
          const ended = !!r.endDate && r.nextDate > r.endDate;
          const next3 = projectDates(r, today, addDays(today, 800), 3);
          return (
            <Card key={r.id} className={r.enabled ? '' : 'opacity-70'}>
              <div className="flex items-center gap-3 mb-2">
                <span className="w-11 h-11 rounded-xl grid place-items-center text-[20px] flex-none" style={{ background: r.type === 'transfer' ? 'rgba(167,139,250,.16)' : `${c?.color ?? '#888'}26` }}>
                  {r.type === 'transfer' ? <ArrowLeftRight size={19} className="trf" /> : c?.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <b className="block truncate">{r.description || (r.type === 'transfer' ? t('transfer') : catName(c))}</b>
                  <small className="muted">{freqLabel(r)} · {r.mode === 'auto' ? t('mode_auto') : t('mode_confirm')}</small>
                </div>
                <Switch on={r.enabled} label={t('enabled')} onChange={(v) => act(() => setRecurringEnabled(db, r.id, v))} />
              </div>
              <Money value={r.amount} sign={r.type === 'income' ? '+' : r.type === 'expense' ? '-' : ''} className={`block text-[20px] font-extrabold ${r.type === 'income' ? 'inc' : r.type === 'expense' ? 'exp' : 'trf'}`} />
              <p className="muted text-[12.5px] my-1">
                {r.type !== 'income' && accById.get(r.fromAccountId)?.name}
                {r.type === 'transfer' && ' ← '}
                {r.type !== 'expense' && accById.get(r.toAccountId)?.name}
              </p>
              <div className="flex flex-wrap gap-1.5 my-2">
                {due && <span className="badge bad">{t('overdue')}: {date(r.nextDate)}</span>}
                {r.lastError === 'insufficient' && <span className="badge bad">{t('insufficient_rec')}</span>}
                {!due && !ended && next3.map((d) => <span key={d} className="badge">{t('scheduled')}: {date(d)}</span>)}
                {ended && <span className="badge">{t('ends')}: {date(r.endDate)}</span>}
                <span className="badge good">{t('completed')}: {digits(posted.length)}</span>
              </div>
              <div className="flex gap-2 flex-wrap mt-3">
                {due && <button type="button" className="btn btn-sm btn-primary" onClick={() => act(() => postRecurringNow(db, r.id, true))}>{t('post_now')}</button>}
                {due && <button type="button" className="btn btn-sm" onClick={() => act(() => postRecurringNow(db, r.id, false))}>{t('skip')}</button>}
                <button type="button" className="btn btn-sm" onClick={() => setEdit(r)}><Pencil size={15} />{t('edit')}</button>
                {posted.length > 0 && <button type="button" className="btn btn-sm" onClick={() => setHist(hist === r.id ? null : r.id)}>{t('history')}</button>}
                <button type="button" className="btn btn-sm btn-danger" onClick={async () => {
                  if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
                  act(() => deleteRecurring(db, r.id));
                }}><Trash2 size={15} />{t('delete')}</button>
              </div>
              {hist === r.id && <div className="mt-3">{posted.slice(0, 24).map((x) => <TxnRow key={x.id} x={x} onOpen={setOpen} />)}</div>}
            </Card>
          );
        })}
      </div>
      {edit && <RecurringForm initial={edit} onClose={() => setEdit(null)} />}
      {open && <TxnDetails x={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function RecurringForm({ initial, onClose }: { initial: Partial<Rule>; onClose: () => void }) {
  const { t, data, num, today, settings, lang, toast, cal } = useApp();
  const active = data.accounts.filter((a) => !a.archived || a.id === initial.fromAccountId || a.id === initial.toAccountId);
  const [first, second] = pickTransferPair(data.accounts, settings.defaultAccountId);
  const [type, setType] = useState<TxType>(initial.type ?? 'expense');
  const [amount, setAmount] = useState(initial.amount ? num(initial.amount) : '');
  const [from, setFrom] = useState(initial.fromAccountId || first);
  const [to, setTo] = useState(initial.toAccountId || (type === 'transfer' ? second : first));
  const [cat, setCat] = useState(initial.categoryId || settings.defaultExpenseCategoryId);
  const [desc, setDesc] = useState(initial.description ?? '');
  const [freq, setFreq] = useState<Frequency>(initial.frequency ?? 'monthly');
  const [interval, setInterval] = useState(String(initial.interval ?? 1));
  const [start, setStart] = useState<string | null>(initial.startDate ?? today);
  const [end, setEnd] = useState<string | null>(initial.endDate ?? '');
  const [mode, setMode] = useState<Rule['mode']>(initial.mode ?? 'auto');
  const [remind, setRemind] = useState(String(initial.remindDays ?? 3));
  const [err, setErr] = useState('');
  const cats = data.categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'));
  const switchType = (k: TxType) => {
    setType(k);
    if (k !== 'transfer' && !data.categories.find((c) => c.id === cat && c.kind === k)) setCat(k === 'income' ? settings.defaultIncomeCategoryId : settings.defaultExpenseCategoryId);
    if (k === 'transfer' && (!to || to === from)) setTo(active.find((a) => a.id !== from)?.id ?? '');
  };
  const save = async () => {
    const a = parseAmount(amount);
    if (!a.ok) return setErr(t(('err_amount_' + a.error) as I18nKey));
    if (!start || end === null) return setErr(t('err_date'));
    const iv = Number(interval.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))));
    try {
      await saveRecurring(db, {
        id: initial.id, type, amount: a.value, fromAccountId: from, toAccountId: to, categoryId: cat, description: desc, frequency: freq,
        interval: iv, calendar: initial.calendar ?? cal, startDate: start, endDate: end, enabled: initial.enabled ?? true, mode,
        remindDays: Math.max(0, Math.min(60, Number(remind) || 0))
      });
      toast(t('saved'));
      onClose();
    } catch (e) {
      const ae = e as { code?: string; params?: Record<string, string> };
      setErr(t((ae.code ?? 'err_generic') as I18nKey, ae.params));
    }
  };
  return (
    <Modal title={initial.id ? t('edit_recurring') : t('new_recurring')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <div className="mb-3">
        <Segmented<TxType> value={type} onChange={switchType} options={[{ value: 'expense', label: t('expense') }, { value: 'income', label: t('income') }, { value: 'transfer', label: t('transfer') }]} />
      </div>
      <Field label={t('amount')}><AmountInput value={amount} onChange={setAmount} /></Field>
      {type !== 'transfer' && <Field label={t('category')}><CategoryChips categories={cats} value={cat} onChange={setCat} /></Field>}
      {type !== 'income' && <Field label={t('from_account')}><AccountSelect accounts={active} value={from} onChange={setFrom} /></Field>}
      {type !== 'expense' && <Field label={t('to_account')}><AccountSelect accounts={active} value={to} onChange={setTo} /></Field>}
      <Field label={t('description')}><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} /></Field>
      <Field label={t('frequency')}>
        <select className="select" value={freq} onChange={(e) => setFreq(e.target.value as Frequency)}>
          {(['daily', 'weekly', 'monthly', 'yearly', 'custom'] as Frequency[]).map((f) => <option key={f} value={f}>{t(('freq_' + f) as I18nKey)}</option>)}
        </select>
      </Field>
      <Field label={t('interval')} hint={lang === 'fa' ? (freq === 'custom' ? 'هر چند روز یک‌بار' : 'مثلاً ۲ یعنی یکی در میان') : freq === 'custom' ? 'Every N days' : 'e.g. 2 = every other period'}>
        <input className="input" inputMode="numeric" value={interval} onChange={(e) => setInterval(e.target.value)} />
      </Field>
      <Field label={t('start_date')}><DateInput value={start ?? ''} onChange={setStart} /></Field>
      <Field label={`${t('end_date')} (${t('optional')})`}><DateInput value={end ?? ''} onChange={setEnd} optional /></Field>
      <Field label={t('mode')}>
        <Segmented<Rule['mode']> value={mode} onChange={setMode} options={[{ value: 'auto', label: t('mode_auto') }, { value: 'confirm', label: t('mode_confirm') }]} />
      </Field>
      <Field label={t('remind_days')}><input className="input" inputMode="numeric" value={remind} onChange={(e) => setRemind(e.target.value.replace(/\D/g, ''))} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}
