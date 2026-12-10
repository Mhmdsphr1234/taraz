import { useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Star, Trash2, TriangleAlert } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, Empty, Field, Modal, Money, PageHeader, Switch } from '../components/ui';
import { AmountInput, ColorSwatches, parseAmount } from '../components/inputs';
import { ACCOUNT_TYPES } from '../lib/defaults';
import { db } from '../db/db';
import { deleteAccount, reorderAccounts, saveAccount, setAccountArchived, setDefaultAccount } from '../db/repo';
import { moveItem, pickDefaultAccount } from '../lib/accounts';
import { accountInUse, totalBalance } from '../lib/ledger';
import type { Account, AccountType } from '../lib/types';
import type { I18nKey } from '../lib/i18n';

export default function Accounts() {
  const { t, data, balances, route, navigate, settings, digits } = useApp();
  const [edit, setEdit] = useState<Partial<Account> | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  useEffect(() => {
    if (route.params.new) { setEdit({}); navigate('accounts'); }
  }, [route.params.new, navigate]);
  const active = data.accounts.filter((a) => !a.archived); // already in the user's order
  const archived = data.accounts.filter((a) => a.archived);
  const defaultId = pickDefaultAccount(data.accounts, settings.defaultAccountId);
  const total = totalBalance(data.accounts, balances); // same figure as the dashboard
  return (
    <>
      <PageHeader title={t('cards_title')}>
        <button type="button" className="btn btn-primary" onClick={() => setEdit({})}><Plus size={18} /> {t('new_account')}</button>
      </PageHeader>
      {active.length > 0 && (
        <Card className="mb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="muted">{t('stat_balance')}</span>
            <Money value={total} className={`text-[20px] font-extrabold ${total < 0 ? 'exp' : ''}`} />
          </div>
          <p className="muted text-[12.5px] leading-6 mt-2 mb-0">{t('cards_hint')}</p>
          {!settings.defaultAccountId && <p className="muted text-[12.5px] leading-6 m-0">{t('default_follows_order')}</p>}
        </Card>
      )}
      {!active.length && !archived.length && <Card><Empty /></Card>}
      {active.length > 0 && <CardList cards={active} defaultId={defaultId} pinned={settings.defaultAccountId} onEdit={setEdit} />}
      {archived.length > 0 && (
        <>
          <div className="flex items-center gap-3 my-3 text-[14px]">
            <Switch on={showArchived} onChange={setShowArchived} label={t('show_archived')} />
            <span>{t('show_archived')} ({digits(archived.length)})</span>
          </div>
          {showArchived && (
            <div className="cards-list">
              {archived.map((a) => <CardRow key={a.id} a={a} onEdit={setEdit} />)}
            </div>
          )}
        </>
      )}
      {edit && <AccountForm initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

interface DragState { id: string; pointerId: number; grab: number; from: number }

/**
 * Reorderable list: drag the handle (mouse, touch, pen), the arrow buttons, or ↑/↓ keys on the handle.
 * While dragging, the DOM order never changes (that would drop the pointer capture on Android WebView);
 * the other cards just slide out of the way with a transform, and the new order is saved on drop.
 */
function CardList({ cards, defaultId, pinned, onEdit }: { cards: Account[]; defaultId: string; pinned: string; onEdit: (a: Account) => void }) {
  const { t, toast, errorToast } = useApp();
  const ids = cards.map((a) => a.id);
  const [dragId, setDragId] = useState('');
  const [dy, setDy] = useState(0);
  const [target, setTarget] = useState(-1);
  const drag = useRef<DragState | null>(null);
  const targetRef = useRef(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<string, HTMLDivElement>());

  const commit = async (next: string[]) => {
    if (next.join() === ids.join()) return;
    try { await reorderAccounts(db, next); toast(t('order_saved')); } catch (e) { errorToast(e); }
  };
  const step = (id: string, d: -1 | 1) => {
    const i = ids.indexOf(id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= ids.length) return;
    void commit(moveItem(ids, i, j));
  };
  const gap = () => {
    const a = rows.current.get(ids[0]);
    const b = rows.current.get(ids[1]);
    return a && b ? Math.max(0, b.offsetTop - a.offsetTop - a.offsetHeight) : 0;
  };

  const onDown = (e: React.PointerEvent<HTMLButtonElement>, id: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = rows.current.get(id);
    if (!el || ids.length < 2) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    const from = ids.indexOf(id);
    drag.current = { id, pointerId: e.pointerId, grab: e.clientY - el.getBoundingClientRect().top, from };
    setDragId(id);
    setDy(0);
    targetRef.current = from;
    setTarget(from);
  };
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const el = d && rows.current.get(d.id);
    if (!d || !el || e.pointerId !== d.pointerId || !listRef.current) return;
    e.preventDefault();
    // keep the dragged card visible near the screen edges
    const main = document.getElementById('main');
    if (main) {
      if (e.clientY < 90) main.scrollBy(0, -14);
      else if (e.clientY > window.innerHeight - 140) main.scrollBy(0, 14);
    }
    const top = e.clientY - listRef.current.getBoundingClientRect().top - d.grab; // dragged card top, list coordinates
    const center = top + el.offsetHeight / 2;
    let k = 0;
    for (const id of ids) {
      if (id === d.id) continue;
      const r = rows.current.get(id);
      if (r && r.offsetTop + r.offsetHeight / 2 < center) k += 1;
    }
    setDy(top - el.offsetTop);
    targetRef.current = k;
    setTarget(k);
  };
  const end = (cancel: boolean) => {
    const d = drag.current;
    drag.current = null;
    const k = targetRef.current;
    targetRef.current = -1;
    setDragId('');
    setDy(0);
    setTarget(-1);
    if (!cancel && d && k >= 0 && k !== d.from) void commit(moveItem(ids, d.from, k));
  };
  const onKey = (e: React.KeyboardEvent, id: string) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); step(id, -1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); step(id, 1); }
  };
  // how far the other cards slide while one is dragged
  const from = drag.current?.from ?? -1;
  const draggedH = dragId ? (rows.current.get(dragId)?.offsetHeight ?? 0) + gap() : 0;
  const shiftOf = (j: number) => {
    if (!dragId || from < 0 || target < 0) return 0;
    if (from < j && j <= target) return -draggedH;
    if (target <= j && j < from) return draggedH;
    return 0;
  };

  return (
    <div className={`cards-list ${dragId ? 'is-dragging' : ''}`} ref={listRef}>
      {cards.map((a, i) => {
        const id = a.id;
        return (
          <CardRow
            key={id}
            a={a}
            onEdit={onEdit}
            isDefault={id === defaultId}
            pinned={id === pinned}
            dragging={dragId === id}
            dy={dragId === id ? dy : shiftOf(i)}
            rowRef={(el) => { if (el) rows.current.set(id, el); else rows.current.delete(id); }}
            handle={
              <button
                type="button"
                className="drag-h"
                aria-label={`${t('drag_to_reorder')}: ${a.name}`}
                title={t('drag_to_reorder')}
                onPointerDown={(e) => onDown(e, id)}
                onPointerMove={onMove}
                onPointerUp={() => end(false)}
                onPointerCancel={() => end(true)}
                onLostPointerCapture={() => { if (drag.current) end(false); }}
                onKeyDown={(e) => onKey(e, id)}
              >
                <GripVertical size={20} />
              </button>
            }
            arrows={
              <>
                <button type="button" className="btn btn-sm btn-icon" disabled={i === 0 || !!dragId} onClick={() => step(id, -1)} aria-label={`${t('move_up')}: ${a.name}`} title={t('move_up')}><ArrowUp size={16} /></button>
                <button type="button" className="btn btn-sm btn-icon" disabled={i === cards.length - 1 || !!dragId} onClick={() => step(id, 1)} aria-label={`${t('move_down')}: ${a.name}`} title={t('move_down')}><ArrowDown size={16} /></button>
              </>
            }
          />
        );
      })}
    </div>
  );
}

function CardRow({ a, onEdit, isDefault, pinned, dragging, dy = 0, rowRef, handle, arrows }: {
  a: Account; onEdit: (a: Account) => void; isDefault?: boolean; pinned?: boolean; dragging?: boolean; dy?: number;
  rowRef?: (el: HTMLDivElement | null) => void; handle?: React.ReactNode; arrows?: React.ReactNode;
}) {
  const { t, data, balances, confirm, toast, errorToast, date } = useApp();
  const b = balances.get(a.id) ?? 0;
  const used = accountInUse(a.id, data.txns, [...data.recurring, ...data.debtMoves]);
  const icon = ACCOUNT_TYPES.find((x) => x.type === a.type)?.icon;
  const toggleDefault = async () => {
    try { await setDefaultAccount(db, pinned ? '' : a.id); toast(t('saved')); } catch (e) { errorToast(e); }
  };
  return (
    <div ref={rowRef} className={`card card-row ${a.archived ? 'opacity-60' : ''} ${dragging ? 'dragging' : ''}`} style={dy ? { transform: `translateY(${dy}px)` } : undefined}>
      <div className="flex items-center gap-2">
        {handle}
        <span className="w-10 h-10 rounded-xl grid place-items-center text-[20px] flex-none" style={{ background: `${a.color}26` }}>{icon}</span>
        <div className="flex-1 min-w-0">
          <b className="block truncate text-[15px]">{a.name}</b>
          <small className="muted flex items-center gap-1.5 flex-wrap">
            {t(('acct_' + a.type) as I18nKey)}{a.archived ? ` · ${t('archived')}` : ''}
            {isDefault && <span className="badge good"><Star size={12} />{t('default_card')}</span>}
          </small>
        </div>
      </div>
      <div className="flex items-end justify-between gap-2 mt-2 flex-wrap">
        <Money value={b} className={`text-[18px] font-extrabold ${b < 0 ? 'exp' : ''}`} />
        <small className="muted text-[11.5px]">{t('opening_balance')}: <Money value={a.openingBalance} /> · {date(a.createdAt)}</small>
      </div>
      {b < 0 && <p className="text-[12.5px] exp flex gap-1 items-start mt-2 mb-0"><TriangleAlert size={15} className="flex-none mt-0.5" />{t('negative_warning')}</p>}
      {a.description && <p className="text-[13px] mt-1 mb-0 selectable muted">{a.description}</p>}
      <div className="card-actions">
        {arrows}
        {!a.archived && (
          <button type="button" className={`btn btn-sm btn-icon ${pinned ? 'btn-primary' : ''}`} onClick={toggleDefault} aria-pressed={!!pinned} aria-label={`${pinned ? t('unset_default') : t('set_default')}: ${a.name}`} title={pinned ? t('unset_default') : t('set_default')}>
            <Star size={16} />
          </button>
        )}
        <button type="button" className="btn btn-sm btn-icon" onClick={() => onEdit(a)} aria-label={`${t('edit')}: ${a.name}`} title={t('edit')}><Pencil size={16} /></button>
        <button type="button" className="btn btn-sm btn-icon" aria-label={`${a.archived ? t('restore') : t('archive')}: ${a.name}`} title={`${a.archived ? t('restore') : t('archive')}${used && !a.archived ? ' – ' + t('err_in_use') : ''}`} onClick={async () => { try { await setAccountArchived(db, a.id, !a.archived); toast(t('saved')); } catch (e) { errorToast(e); } }}>
          {a.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        </button>
        {!used && (
          <button
            type="button"
            className="btn btn-sm btn-icon btn-danger"
            aria-label={`${t('delete')}: ${a.name}`}
            title={t('delete')}
            onClick={async () => {
              if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
              try { await deleteAccount(db, a.id); toast(t('deleted')); } catch (e) { errorToast(e); }
            }}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

function AccountForm({ initial, onClose }: { initial: Partial<Account>; onClose: () => void }) {
  const { t, num, toast } = useApp();
  const [name, setName] = useState(initial.name ?? '');
  const [type, setType] = useState<AccountType>(initial.type ?? 'card');
  const [open, setOpen] = useState(initial.openingBalance !== undefined ? num(initial.openingBalance) : '');
  const [color, setColor] = useState(initial.color ?? '#6a5cf6');
  const [desc, setDesc] = useState(initial.description ?? '');
  const [err, setErr] = useState('');
  const save = async () => {
    if (!name.trim()) return setErr(t('err_name'));
    const o = open.trim() ? parseAmount(open, { allowZero: true }) : ({ ok: true, value: 0 } as const);
    if (!o.ok) return setErr(t(('err_amount_' + o.error) as I18nKey));
    try {
      await saveAccount(db, { ...initial, name, type, openingBalance: o.value, color, description: desc });
      toast(t('saved'));
      onClose();
    } catch (e) {
      const ae = e as { code?: string; params?: Record<string, string> };
      setErr(ae.code ? t(ae.code as I18nKey, ae.params) : t('err_generic'));
    }
  };
  return (
    <Modal
      title={initial.id ? t('edit_account') : t('new_account')}
      onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}
    >
      <p className="muted text-[12.5px] mb-3 flex gap-2"><TriangleAlert size={15} className="flex-none mt-0.5" />{t('acct_note')}</p>
      <Field label={t('name')}><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus /></Field>
      <Field label={t('account_type')}>
        <select className="select" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
          {ACCOUNT_TYPES.map((x) => <option key={x.type} value={x.type}>{x.icon} {t(('acct_' + x.type) as I18nKey)}</option>)}
        </select>
      </Field>
      <Field label={t('opening_balance')}><AmountInput value={open} onChange={setOpen} big={false} /></Field>
      <Field label={t('color')}><ColorSwatches value={color} onChange={setColor} /></Field>
      <Field label={t('description')}><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}
