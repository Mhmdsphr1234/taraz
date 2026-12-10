// Debts & receivables (app 1.4.0): what I owe people (بدهی) and what people owe me (طلب).
import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, HandCoins, Pencil, Plus, Printer, Trash2, UserRound, X } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, Empty, Field, Modal, Money, PageHeader, ProgressBar, Segmented, Switch } from '../components/ui';
import { AmountInput, DateInput, parseAmount } from '../components/inputs';
import { db } from '../db/db';
import { AppError, deleteDebt, deleteDebtPayment, renamePerson, saveDebt, saveDebtPayment } from '../db/repo';
import { addDays, diffDays } from '../lib/dates';
import {
  DEBT_REMIND_DAYS, debtPaid, debtTotals, isDueSoon, isOverdue, paidMap, peopleNames, peopleSummary, personKey, sortDebts, suggestPeople, type PersonSummary
} from '../lib/debts';
import { downloadBlob, stamp } from '../services/download';
import { debtCsv, debtXlsx } from '../services/exports';
import type { Debt, DebtKind, DebtPayment } from '../lib/types';
import type { I18nKey } from '../lib/i18n';

type StatusFilter = 'open' | 'overdue' | 'settled' | '';

/** Inline error text for a failed save (AppError codes are i18n keys; `v` is an amount). */
function useErrText() {
  const { t, num } = useApp();
  return (e: unknown) => {
    if (e instanceof AppError) {
      const vars = { ...e.params };
      if ('v' in vars) vars.v = num(Number(vars.v));
      const s = t(e.code as I18nKey, vars);
      return s === e.code ? t('err_generic') : s;
    }
    console.error(e);
    return t('err_generic');
  };
}

export default function Debts() {
  const app = useApp();
  const { t, data, today, route, navigate, digits, date, toast, lang, currency, unit, num } = app;
  const [view, setView] = useState<'list' | 'people'>('list');
  const [kind, setKind] = useState<'' | DebtKind>('');
  const [status, setStatus] = useState<StatusFilter>('open');
  const [person, setPerson] = useState(''); // personKey
  const [edit, setEdit] = useState<Partial<Debt> | null>(null);
  const [pay, setPay] = useState<{ debt: Debt; edit?: DebtPayment } | null>(null);
  const [expanded, setExpanded] = useState('');
  const [rename, setRename] = useState<PersonSummary | null>(null);

  // deep links: #/debts?new=1 , #/debts?id=<debt id> (from the dashboard, calendar or transactions)
  useEffect(() => {
    if (route.params.new) { setEdit({}); navigate('debts'); }
  }, [route.params.new, navigate]);
  useEffect(() => {
    const id = route.params.id;
    if (!id) return;
    const d = data.debts.find((x) => x.id === id);
    if (d) { setView('list'); setKind(''); setPerson(''); setStatus(''); setExpanded(id); }
  }, [route.params.id, data.debts]);
  useEffect(() => {
    if (!route.params.id || expanded !== route.params.id) return;
    const el = document.getElementById('debt-' + route.params.id);
    el?.scrollIntoView({ block: 'center' });
  }, [expanded, route.params.id]);

  const paid = useMemo(() => paidMap(data.debtPayments), [data.debtPayments]);
  const totals = useMemo(() => debtTotals(data.debts, data.debtPayments, today), [data.debts, data.debtPayments, today]);
  const people = useMemo(() => peopleSummary(data.debts, data.debtPayments, today), [data.debts, data.debtPayments, today]);
  const list = useMemo(() => {
    const rows = data.debts.filter((d) => {
      if (kind && d.kind !== kind) return false;
      if (person && personKey(d.person) !== person) return false;
      const rem = d.amount - (paid.get(d.id) ?? 0);
      if (status === 'open' && rem <= 0) return false;
      if (status === 'settled' && rem > 0) return false;
      if (status === 'overdue' && !(rem > 0 && d.dueDate && d.dueDate < today)) return false;
      return true;
    });
    return sortDebts(rows, data.debtPayments);
  }, [data.debts, data.debtPayments, kind, person, status, paid, today]);

  const ctx = { lang, currency: currency!, accounts: data.accounts, categories: data.categories };
  const fileBase = `taraz-debts_${today}`;
  const netSign = totals.net > 0 ? '+' : totals.net < 0 ? '-' : '';

  return (
    <>
      <PageHeader title={t('nav_debts')}>
        <span className="flex gap-2 flex-wrap no-print">
          <button type="button" className="btn btn-primary" onClick={() => setEdit({})}><Plus size={18} /> {t('new_debt')}</button>
        </span>
      </PageHeader>
      <div className="print-only mb-4">
        <h2 style={{ margin: 0 }}>{t('app')} — {t('nav_debts')}</h2>
        <div>{t('generated')}: {date(today)} · {stamp()}</div>
      </div>
      <p className="muted text-[13px] mb-3 no-print">{t('debt_hint')}</p>

      <div className="stats three">
        <button type="button" className="stat g-ex" onClick={() => { setView('list'); setKind('owe'); setStatus('open'); setPerson(''); }}>
          <div className="min-w-0">
            <span className="lbl">{t('total_owe')}</span>
            <span className={`amt ${num(totals.owe).length > 11 ? 'long' : ''}`}><bdi dir="ltr">{num(totals.owe)}</bdi><small>{unit}</small></span>
            <span className="delta" style={{ opacity: 0.85 }}>{t('debts_open_n', { n: digits(totals.openOwe) })}</span>
          </div>
          <span className="ico" aria-hidden="true">📤</span>
        </button>
        <button type="button" className="stat g-in" onClick={() => { setView('list'); setKind('owed'); setStatus('open'); setPerson(''); }}>
          <div className="min-w-0">
            <span className="lbl">{t('total_owed')}</span>
            <span className={`amt ${num(totals.owed).length > 11 ? 'long' : ''}`}><bdi dir="ltr">{num(totals.owed)}</bdi><small>{unit}</small></span>
            <span className="delta" style={{ opacity: 0.85 }}>{t('debts_open_n', { n: digits(totals.openOwed) })}</span>
          </div>
          <span className="ico" aria-hidden="true">📥</span>
        </button>
        <button type="button" className="stat g-net" onClick={() => { setView('list'); setKind(''); setStatus(totals.overdue ? 'overdue' : 'open'); setPerson(''); }}>
          <div className="min-w-0">
            <span className="lbl">{t('debt_net')}</span>
            <span className={`amt ${num(totals.net).length > 11 ? 'long' : ''}`}><bdi dir="ltr">{netSign}{num(Math.abs(totals.net))}</bdi><small>{unit}</small></span>
            {totals.overdue > 0 ? <span className="badge bad mt-1">{t('debts_overdue_n', { n: digits(totals.overdue) })}</span> : <span className="delta">&nbsp;</span>}
          </div>
          <span className="ico" aria-hidden="true">⚖️</span>
        </button>
      </div>

      <Card className="mb-4 no-print">
        <div className={`flex items-center gap-2 flex-wrap ${view === 'list' ? 'mb-3' : ''}`}>
          <Segmented<'list' | 'people'> small value={view} onChange={setView} options={[{ value: 'list', label: t('list_view') }, { value: 'people', label: `${t('people')} (${digits(people.length)})` }]} />
        </div>
        {view === 'list' && (
          <div className="filters compact !mb-0">
            <Field label={t('type')}>
              <select className="select" value={kind} onChange={(e) => setKind(e.target.value as '' | DebtKind)}>
                <option value="">{t('all')}</option>
                <option value="owe">{t('debt_owe')}</option>
                <option value="owed">{t('debt_owed')}</option>
              </select>
            </Field>
            <Field label={t('status')}>
              <select className="select" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
                <option value="open">{t('debt_open')}</option>
                <option value="overdue">{t('overdue')}</option>
                <option value="settled">{t('debt_settled')}</option>
                <option value="">{t('all')}</option>
              </select>
            </Field>
            <Field label={t('person')}>
              <select className="select" value={person} onChange={(e) => setPerson(e.target.value)}>
                <option value="">{t('all')}</option>
                {people.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
              </select>
            </Field>
          </div>
        )}
      </Card>

      {view === 'list' && (
        <Card>
          {list.length ? list.map((d) => (
            <DebtItem key={d.id} d={d} open={expanded === d.id} onToggle={() => setExpanded(expanded === d.id ? '' : d.id)} onEdit={() => setEdit(d)} onPay={(p) => setPay({ debt: d, edit: p })} />
          )) : <Empty />}
        </Card>
      )}
      {view === 'people' && (
        <Card>
          {people.length ? people.map((p) => (
            <div key={p.key} className="flex items-center gap-3 py-3 border-b border-[var(--line)] flex-wrap">
              <span className="ic flex-none" style={{ background: 'var(--tint)', color: 'var(--ac)', width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center' }}><UserRound size={19} /></span>
              <div className="min-w-0" style={{ flex: '1 1 160px' }}>
                <b className="block truncate">{p.name}</b>
                <small className="muted">
                  {t('debts_open_n', { n: digits(p.open) })}
                  {p.overdue > 0 && <> · <span className="exp">{t('debts_overdue_n', { n: digits(p.overdue) })}</span></>}
                  {p.nextDue && <> · {t('due_date')}: {date(p.nextDue)}</>}
                </small>
              </div>
              <div className="text-[13px] text-end" style={{ minWidth: 120 }}>
                {p.owed > 0 && <div><span className="muted">{t('they_owe_you')}: </span><Money value={p.owed} className="inc font-bold" /></div>}
                {p.owe > 0 && <div><span className="muted">{t('you_owe_them')}: </span><Money value={p.owe} className="exp font-bold" /></div>}
                {!p.owed && !p.owe && <span className="badge good">{t('debt_settled')}</span>}
              </div>
              <span className="flex gap-1">
                <button type="button" className="btn btn-sm" onClick={() => { setPerson(p.key); setKind(''); setStatus(''); setView('list'); }}>{t('view_all')}</button>
                <button type="button" className="btn btn-sm" onClick={() => setRename(p)}><Pencil size={14} />{t('rename_person')}</button>
              </span>
            </div>
          )) : <Empty />}
        </Card>
      )}
      <p className="muted text-[12.5px] mt-3 leading-6">{t('debt_not_income')}</p>
      {data.debts.length > 0 && (
        <div className="flex gap-2 flex-wrap no-print">
          <button type="button" className="btn btn-sm" onClick={() => { downloadBlob(debtCsv(data.debts, data.debtPayments, ctx, today), `${fileBase}.csv`, 'text/csv;charset=utf-8'); toast(t('done')); }}><FileText size={15} />{t('export_csv')}</button>
          <button type="button" className="btn btn-sm" onClick={() => { downloadBlob(debtXlsx(data.debts, data.debtPayments, ctx, today) as BlobPart, `${fileBase}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast(t('done')); }}><FileSpreadsheet size={15} />{t('export_xlsx')}</button>
          <button type="button" className="btn btn-sm" onClick={() => window.print()} title={t('pdf_hint')}><Printer size={15} />{t('export_pdf')}</button>
        </div>
      )}
      {edit && <DebtForm initial={edit} onClose={() => setEdit(null)} />}
      {pay && <PaymentForm debt={pay.debt} edit={pay.edit} onClose={() => setPay(null)} />}
      {rename && <RenameForm p={rename} onClose={() => setRename(null)} />}
    </>
  );
}

function DueLabel({ d, payments }: { d: Debt; payments: DebtPayment[] }) {
  const { t, today, digits, date } = useApp();
  if (!d.dueDate) return <span className="muted">{t('no_due')}</span>;
  if (isOverdue(d, payments, today)) return <span className="badge bad" style={{ whiteSpace: 'normal' }}>{t('overdue_by', { n: digits(diffDays(d.dueDate, today)) })} · {date(d.dueDate)}</span>;
  const open = d.amount - debtPaid(payments, d.id) > 0;
  if (!open) return <span className="muted">{t('due_date')}: {date(d.dueDate)}</span>;
  const n = diffDays(today, d.dueDate);
  const soon = isDueSoon(d, payments, today, addDays(today, DEBT_REMIND_DAYS));
  return <span className={soon ? 'badge warn' : 'muted'} style={{ whiteSpace: 'normal' }}>{n === 0 ? t('due_today') : t('due_in', { n: digits(n) })} · {date(d.dueDate)}</span>;
}

function DebtItem({ d, open, onToggle, onEdit, onPay }: { d: Debt; open: boolean; onToggle: () => void; onEdit: () => void; onPay: (p?: DebtPayment) => void }) {
  const { t, data, today, date, digits, accById, confirm, toast, errorToast } = useApp();
  const pays = data.debtPayments.filter((p) => p.debtId === d.id).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
  const paidSum = debtPaid(data.debtPayments, d.id);
  const rem = Math.max(0, d.amount - paidSum);
  const settled = rem <= 0;
  const overdue = isOverdue(d, data.debtPayments, today);
  const owe = d.kind === 'owe';
  return (
    <div id={'debt-' + d.id} className="py-3 border-b border-[var(--line)]" style={overdue ? { borderInlineStart: '3px solid var(--exp)', paddingInlineStart: 10 } : undefined}>
      <div className="flex items-start gap-3">
        <span className="flex-none" style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: owe ? 'rgba(255,92,108,.14)' : 'rgba(46,229,157,.14)', color: owe ? 'var(--exp)' : 'var(--inc)' }}>
          <HandCoins size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <b className="truncate text-[15px]">{d.person}</b>
            <span className={`badge ${owe ? 'bad' : 'good'}`}>{t(owe ? 'debt_owe' : 'debt_owed')}</span>
            {settled && <span className="badge good">{t('debt_settled')}</span>}
          </div>
          {d.description && <div className="text-[13.5px] selectable truncate">{d.description}</div>}
          <div className="text-[12.5px] mt-1 flex gap-x-2 gap-y-1 flex-wrap items-center">
            <span className="muted">{date(d.date)}</span>
            <DueLabel d={d} payments={data.debtPayments} />
            <span className="muted">{d.accountId ? t('via_account', { a: accById.get(d.accountId)?.name ?? '—' }) : t('record_only')}</span>
          </div>
        </div>
        <div className="text-end flex-none">
          <Money value={rem} className={`font-extrabold text-[15px] ${settled ? 'muted' : owe ? 'exp' : 'inc'}`} />
          <div className="muted text-[12px]">{t('of')} <Money value={d.amount} unit={false} /></div>
        </div>
      </div>
      <div className="my-2"><ProgressBar ratio={d.amount ? paidSum / d.amount : 0} color={settled ? 'var(--inc)' : owe ? 'var(--exp)' : 'var(--inc)'} /></div>
      <div className="flex gap-2 flex-wrap">
        <button type="button" className="btn btn-sm btn-primary" disabled={settled} onClick={() => onPay()}><Plus size={15} />{t(owe ? 'pay_back' : 'receive')}</button>
        <button type="button" className="btn btn-sm" onClick={onEdit}><Pencil size={15} />{t('edit')}</button>
        <button type="button" className="btn btn-sm" onClick={onToggle}>{t('history')} ({digits(pays.length)})</button>
        <button type="button" className="btn btn-sm btn-danger" aria-label={t('delete')} onClick={async () => {
          if (!(await confirm({ message: t('debt_delete_msg'), danger: true, confirmLabel: t('delete') }))) return;
          try { await deleteDebt(db, d.id); toast(t('deleted')); } catch (e) { errorToast(e); }
        }}><Trash2 size={15} /></button>
      </div>
      {open && (
        <div className="mt-2">
          {d.note && <p className="muted text-[13px] selectable my-1">{d.note}</p>}
          {pays.map((p) => (
            <div key={p.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] text-[13.5px]">
              <span className={owe ? 'exp' : 'inc'}>{owe ? '-' : '+'}</span>
              <Money value={p.amount} className="font-bold" />
              <span className="muted flex-1 min-w-0 truncate">
                {date(p.date)} · {p.accountId ? t('via_account', { a: accById.get(p.accountId)?.name ?? '—' }) : t('record_only')}{p.note && ` · ${p.note}`}
              </span>
              <button type="button" className="btn btn-icon !w-8 !h-8 !min-h-8" aria-label={t('edit')} onClick={() => onPay(p)}><Pencil size={14} /></button>
              <button type="button" className="btn btn-icon !w-8 !h-8 !min-h-8" aria-label={t('delete')} onClick={async () => {
                if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
                try { await deleteDebtPayment(db, p.id); toast(t('deleted')); } catch (er) { errorToast(er); }
              }}><X size={14} /></button>
            </div>
          ))}
          {!pays.length && <Empty />}
        </div>
      )}
    </div>
  );
}

/** Active cards for a picker, plus the record's own card if it was archived meanwhile. */
function useMoveAccounts(keep: string) {
  const { data } = useApp();
  return data.accounts.filter((a) => !a.archived || a.id === keep);
}

function AccountPick({ value, onChange, keep }: { value: string; onChange: (v: string) => void; keep: string }) {
  const { num, balances, unit } = useApp();
  const accounts = useMoveAccounts(keep);
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      {!value && <option value="">—</option>}
      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {num(balances.get(a.id) ?? 0)} {unit}</option>)}
    </select>
  );
}

export function DebtForm({ initial, onClose }: { initial: Partial<Debt>; onClose: () => void }) {
  const { t, num, data, today, toast, settings } = useApp();
  const errText = useErrText();
  const [kind, setKind] = useState<DebtKind>(initial.kind ?? 'owe');
  const [person, setPerson] = useState(initial.person ?? '');
  const [amount, setAmount] = useState(initial.amount ? num(initial.amount) : '');
  const [desc, setDesc] = useState(initial.description ?? '');
  const [date, setDate] = useState<string | null>(initial.date ?? today);
  const [due, setDue] = useState<string | null>(initial.dueDate ?? '');
  const [note, setNote] = useState(initial.note ?? '');
  const firstActive = data.accounts.find((a) => !a.archived && a.id === settings.defaultAccountId)?.id ?? data.accounts.find((a) => !a.archived)?.id ?? '';
  const [moved, setMoved] = useState(!!initial.accountId);
  const [accountId, setAccountId] = useState(initial.accountId || firstActive);
  const [focus, setFocus] = useState(false);
  const [err, setErr] = useState('');
  const names = useMemo(() => peopleNames(data.debts), [data.debts]);
  const sugg = focus ? suggestPeople(names, person) : [];
  const hasAccounts = data.accounts.some((a) => !a.archived) || !!initial.accountId;
  const save = async () => {
    const a = parseAmount(amount);
    if (!person.trim()) return setErr(t('err_person'));
    if (!a.ok) return setErr(t(('err_amount_' + a.error) as I18nKey));
    if (!date || due === null) return setErr(t('err_date'));
    try {
      await saveDebt(db, { id: initial.id, kind, person, amount: a.value, description: desc, date, dueDate: due, note, accountId: moved ? accountId : '' });
      toast(t('saved'));
      onClose();
    } catch (e) {
      setErr(errText(e));
    }
  };
  return (
    <Modal title={initial.id ? t('edit_debt') : t('new_debt')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <div className="mb-3"><Segmented<DebtKind> value={kind} onChange={setKind} options={[{ value: 'owe', label: t('debt_owe_long') }, { value: 'owed', label: t('debt_owed_long') }]} /></div>
      <div className="field">
        <span id="debt-person-l">{t('person')}</span>
        <input id="debt-person" aria-labelledby="debt-person-l" className="input" value={person} maxLength={80} placeholder={t('person_ph')} autoComplete="off" autoFocus={!initial.id}
          onChange={(e) => setPerson(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => window.setTimeout(() => setFocus(false), 150)} />
        {sugg.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2" role="listbox" aria-label={t('people')}>
            {sugg.map((n) => (
              <button type="button" role="option" aria-selected={false} key={n} className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => { setPerson(n); setFocus(false); }}>
                <UserRound size={14} /> {n}
              </button>
            ))}
          </div>
        )}
      </div>
      <Field label={t('amount')}><AmountInput value={amount} onChange={setAmount} /></Field>
      <Field label={t('debt_reason')}><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} placeholder={t('debt_reason_ph')} /></Field>
      <Field label={t('date')}><DateInput value={date ?? ''} onChange={setDate} /></Field>
      <Field label={`${t('due_date')} (${t('optional')})`}><DateInput value={due ?? ''} onChange={setDue} optional /></Field>
      {hasAccounts && (
        <div className="field">
          <div className="flex items-center gap-3">
            <span className="flex-1 text-[14px]">{t('money_moved')}</span>
            <Switch on={moved} onChange={setMoved} label={t('money_moved')} />
          </div>
          {moved && <div className="mt-2"><AccountPick value={accountId} onChange={setAccountId} keep={initial.accountId ?? ''} /></div>}
          <small className="muted block mt-1 text-[12px] leading-5">{moved ? t(kind === 'owed' ? 'money_moved_owed' : 'money_moved_owe') : t('money_moved_off')} {moved && t('debt_not_income')}</small>
        </div>
      )}
      <Field label={`${t('note')} (${t('optional')})`}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}

function PaymentForm({ debt, edit, onClose }: { debt: Debt; edit?: DebtPayment; onClose: () => void }) {
  const { t, num, data, today, toast, accById } = useApp();
  const errText = useErrText();
  const open = Math.max(0, debt.amount - debtPaid(data.debtPayments, debt.id, edit?.id));
  const [amount, setAmount] = useState(edit ? num(edit.amount) : '');
  const [date, setDate] = useState<string | null>(edit?.date ?? (today < debt.date ? debt.date : today));
  const [note, setNote] = useState(edit?.note ?? '');
  const debtAcc = debt.accountId && accById.get(debt.accountId) && !accById.get(debt.accountId)!.archived ? debt.accountId : '';
  const firstActive = data.accounts.find((a) => !a.archived)?.id ?? '';
  const [moved, setMoved] = useState(edit ? !!edit.accountId : !!debt.accountId);
  const [accountId, setAccountId] = useState(edit?.accountId || debtAcc || firstActive);
  const [err, setErr] = useState('');
  const owe = debt.kind === 'owe';
  const hasAccounts = data.accounts.some((a) => !a.archived) || !!edit?.accountId;
  const save = async () => {
    const a = parseAmount(amount);
    if (!a.ok) return setErr(t(('err_amount_' + a.error) as I18nKey));
    if (a.value > open) return setErr(t('err_overpay', { v: num(open) }));
    if (!date) return setErr(t('err_date'));
    try {
      await saveDebtPayment(db, { id: edit?.id, debtId: debt.id, amount: a.value, date, note, accountId: moved ? accountId : '' });
      toast(t('saved'));
      onClose();
    } catch (e) {
      setErr(errText(e));
    }
  };
  return (
    <Modal title={`${t(owe ? 'pay_back' : 'receive')} · ${debt.person}`} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <p className="text-[14px] mt-0 mb-3">
        {debt.description && <span className="muted">{debt.description} · </span>}
        {t('remaining')}: <Money value={open} className="font-bold" />
      </p>
      <Field label={t('amount')}><AmountInput value={amount} onChange={setAmount} autoFocus /></Field>
      <button type="button" className="btn btn-sm mb-3" disabled={open <= 0} onClick={() => setAmount(num(open))}>{t('settle_full')}</button>
      <Field label={t('date')}><DateInput value={date ?? ''} onChange={setDate} /></Field>
      {hasAccounts && (
        <div className="field">
          <div className="flex items-center gap-3">
            <span className="flex-1 text-[14px]">{t('money_moved')}</span>
            <Switch on={moved} onChange={setMoved} label={t('money_moved')} />
          </div>
          {moved && <div className="mt-2"><AccountPick value={accountId} onChange={setAccountId} keep={edit?.accountId ?? ''} /></div>}
          <small className="muted block mt-1 text-[12px] leading-5">{moved ? t(owe ? 'payment_owe_acc' : 'payment_owed_acc') : t('money_moved_off')}</small>
        </div>
      )}
      <Field label={`${t('note')} (${t('optional')})`}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}

function RenameForm({ p, onClose }: { p: PersonSummary; onClose: () => void }) {
  const { t, toast, digits } = useApp();
  const errText = useErrText();
  const [name, setName] = useState(p.name);
  const [err, setErr] = useState('');
  const save = async () => {
    try {
      const n = await renamePerson(db, p.name, name);
      toast(t('renamed_n', { n: digits(n) }));
      onClose();
    } catch (e) {
      setErr(errText(e));
    }
  };
  return (
    <Modal title={`${t('rename_person')} · ${p.name}`} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <Field label={t('person')}><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}
