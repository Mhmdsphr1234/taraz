import { useCallback } from 'react';
import { ArrowLeftRight, Copy, HandCoins, Pencil, Repeat, Trash2 } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Money } from './ui';
import { db } from '../db/db';
import { deleteTxn } from '../db/repo';
import type { Txn } from '../lib/types';
import type { DebtMove } from '../lib/debts';

export function useTxnLabel() {
  const { accById, catById, catName, t } = useApp();
  return (x: Txn) => {
    const c = catById.get(x.categoryId);
    const title = x.description || (x.type === 'transfer' ? t('transfer') : catName(c));
    const accs = x.type === 'transfer'
      ? `${accById.get(x.fromAccountId)?.name ?? '—'} ← ${accById.get(x.toAccountId)?.name ?? '—'}`
      : accById.get(x.type === 'income' ? x.toAccountId : x.fromAccountId)?.name ?? '—';
    return { title, accs, cat: c, catLabel: x.type === 'transfer' ? t('transfer') : catName(c) };
  };
}

export function TxnIcon({ x }: { x: Txn }) {
  const { catById } = useApp();
  const c = catById.get(x.categoryId);
  if (x.type === 'transfer')
    return (
      <span className="ic" style={{ background: 'var(--s-info)', color: 'var(--trf)' }}>
        <ArrowLeftRight size={19} />
      </span>
    );
  return (
    <span className="ic" style={{ background: `${c?.color ?? '#888'}22` }}>
      {c?.icon ?? '•'}
    </span>
  );
}

export function TxnRow({ x, onOpen, actions, showCategory = true }: { x: Txn; onOpen: (x: Txn) => void; actions?: boolean; showCategory?: boolean }) {
  const { date, t, openTxnForm, confirm, errorToast, toast, lang } = useApp();
  const label = useTxnLabel()(x);
  const sign = x.type === 'income' ? '+' : x.type === 'expense' ? '-' : '';
  // colour only where it means something: income green, spending neutral, transfers calm blue
  const cls = x.type === 'income' ? 'inc' : x.type === 'expense' ? '' : 'trf';
  const arrow = lang === 'fa' ? label.accs : label.accs.replace('←', '→');
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="row" onClick={() => onOpen(x)}>
        <TxnIcon x={x} />
        <span className="main">
          <b>{label.title}</b>
          <small>
            {date(x.date)} · {showCategory && x.type !== 'transfer' ? `${label.catLabel} · ` : ''}
            {arrow}
            {x.recurringId && <Repeat size={12} className="inline ms-1 align-[-1px]" aria-label={t('from_recurring')} />}
            {x.tags.length > 0 && <span> · {x.tags.map((g) => '#' + g).join(' ')}</span>}
          </small>
        </span>
        <Money value={x.amount} sign={sign} className={`amt ${cls}`} />
      </button>
      {actions && (
        <span className="row-actions chrome">
          <button type="button" className="btn btn-icon" aria-label={t('edit')} title={t('edit')} onClick={() => openTxnForm({ edit: x })}>
            <Pencil size={16} />
          </button>
          <button type="button" className="btn btn-icon" aria-label={t('duplicate')} title={t('duplicate')} onClick={() => openTxnForm({ duplicate: x })}>
            <Copy size={16} />
          </button>
          <button
            type="button"
            className="btn btn-icon btn-danger"
            aria-label={t('delete')}
            title={t('delete')}
            onClick={async () => {
              if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
              try {
                await deleteTxn(db, x.id);
                toast(t('deleted'));
              } catch (e) {
                errorToast(e);
              }
            }}
          >
            <Trash2 size={16} />
          </button>
        </span>
      )}
    </div>
  );
}

/** Title of an account movement caused by a debt (lent / borrowed / paid back / received). */
export function useMoveLabel() {
  const { t } = useApp();
  return useCallback((m: DebtMove) => {
    const k = m.moveKind === 'open' ? (m.debtKind === 'owed' ? 'move_lent' : 'move_borrowed') : m.debtKind === 'owe' ? 'move_repaid' : 'move_received';
    return t(k, { p: m.person });
  }, [t]);
}

/** Read-only row for a debt movement in the transactions list; opens the debt. Never income/expense. */
export function DebtMoveRow({ m }: { m: DebtMove }) {
  const { date, t, accById, navigate } = useApp();
  const title = useMoveLabel()(m);
  const out = !!m.fromAccountId;
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="row" onClick={() => navigate('debts', { id: m.debtId })}>
        <span className="ic" style={{ background: 'var(--s-info)', color: 'var(--info)' }}>
          <HandCoins size={19} />
        </span>
        <span className="main">
          <b>{title}{m.description ? ` · ${m.description}` : ''}</b>
          <small>
            {date(m.date)} · {t('debt_movement')} · {accById.get(out ? m.fromAccountId : m.toAccountId)?.name ?? '—'}
          </small>
        </span>
        <Money value={m.amount} sign={out ? '-' : '+'} className="amt trf" />
      </button>
    </div>
  );
}
