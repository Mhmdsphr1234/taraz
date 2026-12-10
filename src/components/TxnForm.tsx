import { useMemo, useState } from 'react';
import { ChevronDown, Copy, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../hooks/app';
import { db } from '../db/db';
import { deleteTxn, saveTxn } from '../db/repo';
import { AccountSelect, AmountInput, CategoryChips, DateInput, parseAmount } from './inputs';
import { Field, Modal, Money, Segmented } from './ui';
import { useTxnLabel } from './TxnRow';
import { pickTransferPair } from '../lib/accounts';
import type { Txn, TxType } from '../lib/types';
import type { I18nKey } from '../lib/i18n';

export function TxnForm() {
  const { txnForm, closeTxnForm, data, settings, t, num, today, toast, errorToast, navigate } = useApp();
  const base = txnForm?.edit ?? txnForm?.duplicate;
  const editing = !!txnForm?.edit;
  const active = data.accounts.filter((a) => !a.archived);
  // new expense/income: the pinned default card, else the top card of the Cards list; transfer: the first two
  const [firstAcc, secondAcc] = pickTransferPair(data.accounts, settings.defaultAccountId);
  const defCat = (k: TxType) => (k === 'income' ? settings.defaultIncomeCategoryId : settings.defaultExpenseCategoryId);
  const [type, setType] = useState<TxType>(base?.type ?? txnForm?.type ?? 'expense');
  const [amount, setAmount] = useState(base ? num(base.amount) : '');
  const [from, setFrom] = useState(base?.fromAccountId || firstAcc);
  const [to, setTo] = useState(base?.toAccountId || (type === 'transfer' ? secondAcc : firstAcc));
  const [cat, setCat] = useState(base?.categoryId || defCat(base?.type ?? txnForm?.type ?? 'expense'));
  const [date, setDate] = useState<string | null>(editing ? base!.date : txnForm?.date ?? today);
  const [desc, setDesc] = useState(base?.description ?? '');
  const [note, setNote] = useState(base?.note ?? '');
  const [tags, setTags] = useState((base?.tags ?? []).join('، '));
  const [more, setMore] = useState(!!(base?.note || base?.tags.length));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const accList = useMemo(() => {
    const ids = new Set([base?.fromAccountId, base?.toAccountId]);
    return data.accounts.filter((a) => !a.archived || ids.has(a.id));
  }, [data.accounts, base]);
  const cats = data.categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'));

  if (!txnForm) return null;

  const switchType = (k: TxType) => {
    setType(k);
    setErr('');
    if (k !== 'transfer') {
      const valid = data.categories.find((c) => c.id === cat && c.kind === k);
      if (!valid) setCat(defCat(k) || data.categories.find((c) => c.kind === k)?.id || '');
    }
    if (k === 'transfer' && (!to || to === from)) setTo(active.find((a) => a.id !== from)?.id ?? '');
    if (k === 'income' && !to) setTo(firstAcc);
  };

  const save = async () => {
    const a = parseAmount(amount);
    if (!a.ok) return setErr(t(('err_amount_' + a.error) as I18nKey));
    if (date === null || !date) return setErr(t('err_date'));
    setBusy(true);
    try {
      await saveTxn(db, {
        id: editing ? base!.id : undefined,
        type,
        amount: a.value,
        fromAccountId: type === 'income' ? '' : from,
        toAccountId: type === 'expense' ? '' : to,
        categoryId: type === 'transfer' ? '' : cat,
        date,
        description: desc,
        note,
        tags: tags.split(/[,،]/).map((s) => s.trim()).filter(Boolean)
      });
      toast(t('saved'));
      closeTxnForm();
    } catch (e) {
      const ae = e as { code?: string; params?: Record<string, string> };
      if (ae.code) setErr(t(ae.code as I18nKey, ae.params));
      else errorToast(e);
    } finally {
      setBusy(false);
    }
  };

  if (!active.length && !editing) {
    return (
      <Modal title={t('new_txn')} onClose={closeTxnForm}>
        <p className="muted">{t('err_account_required')}</p>
        <button type="button" className="btn btn-primary w-full my-3" onClick={() => { closeTxnForm(); navigate('accounts', { new: '1' }); }}>
          {t('new_account')}
        </button>
      </Modal>
    );
  }

  return (
    <Modal
      title={editing ? t('edit_txn') : t('new_txn')}
      onClose={closeTxnForm}
      footer={
        <>
          <button type="button" className="btn" onClick={closeTxnForm}>{t('cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{t('save')}</button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="mb-3">
          <Segmented<TxType>
            value={type}
            onChange={switchType}
            options={[
              { value: 'expense', label: t('expense') },
              { value: 'income', label: t('income') },
              { value: 'transfer', label: t('transfer') }
            ]}
          />
        </div>
        <Field label={t('amount')}>
          <AmountInput value={amount} onChange={(v) => { setAmount(v); setErr(''); }} autoFocus={!editing} />
        </Field>
        {type !== 'transfer' && (
          <Field label={t('category')}>
            <CategoryChips categories={cats} value={cat} onChange={setCat} />
          </Field>
        )}
        {type === 'transfer' && <p className="muted text-[12.5px] -mt-1 mb-3">{t('transfer_note')}</p>}
        <div className="grid gap-x-3" style={{ gridTemplateColumns: type === 'transfer' ? 'repeat(auto-fit, minmax(min(200px,100%),1fr))' : 'minmax(0,1fr)' }}>
          {type !== 'income' && (
            <Field label={t('from_account')}>
              <AccountSelect accounts={accList} value={from} onChange={setFrom} />
            </Field>
          )}
          {type !== 'expense' && (
            <Field label={t('to_account')}>
              <AccountSelect accounts={accList} value={to} onChange={setTo} />
            </Field>
          )}
        </div>
        <Field label={t('date')}>
          <DateInput value={date ?? ''} onChange={setDate} />
        </Field>
        <Field label={t('description')}>
          <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} />
        </Field>
        {!more ? (
          <button type="button" className="link mb-2" onClick={() => setMore(true)}>
            <ChevronDown size={16} /> {t('more_fields')}
          </button>
        ) : (
          <>
            <Field label={t('note')}>
              <textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
            </Field>
            <Field label={t('tags')} hint={t('tags_hint')}>
              <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} />
            </Field>
          </>
        )}
        <p className="err" role="alert">{err}</p>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function TxnDetails({ x, onClose }: { x: Txn; onClose: () => void }) {
  const { t, date, accById, openTxnForm, confirm, toast, errorToast } = useApp();
  const l = useTxnLabel()(x);
  const sign = x.type === 'income' ? '+' : x.type === 'expense' ? '-' : '';
  const cls = x.type === 'income' ? 'inc' : x.type === 'expense' ? 'exp' : 'trf';
  const rows: Array<[string, React.ReactNode]> = [
    [t('type'), t(x.type)],
    [t('date'), date(x.date)],
    ...(x.type !== 'income' ? [[t('from_account'), accById.get(x.fromAccountId)?.name ?? '—'] as [string, string]] : []),
    ...(x.type !== 'expense' ? [[t('to_account'), accById.get(x.toAccountId)?.name ?? '—'] as [string, string]] : []),
    ...(x.type !== 'transfer' ? [[t('category'), `${l.cat?.icon ?? ''} ${l.catLabel}`] as [string, string]] : []),
    [t('description'), x.description || '—'],
    [t('note'), x.note || '—'],
    [t('tags'), x.tags.length ? x.tags.map((g) => '#' + g).join(' ') : '—']
  ];
  return (
    <Modal
      title={t('txn_details')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-danger" onClick={async () => {
            if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
            try { await deleteTxn(db, x.id); toast(t('deleted')); onClose(); } catch (e) { errorToast(e); }
          }}>
            <Trash2 size={16} /> {t('delete')}
          </button>
          <button type="button" className="btn" onClick={() => { onClose(); openTxnForm({ duplicate: x }); }}>
            <Copy size={16} /> {t('duplicate')}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => { onClose(); openTxnForm({ edit: x }); }}>
            <Pencil size={16} /> {t('edit')}
          </button>
        </>
      }
    >
      <div className="text-center py-3">
        <Money value={x.amount} sign={sign} className={`text-[28px] font-extrabold ${cls}`} />
        <div className="muted mt-1">{l.title}</div>
        {x.recurringId && <div className="badge mt-2">{t('from_recurring')}</div>}
      </div>
      <table className="tbl selectable">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th style={{ width: '38%' }}>{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
