import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, Empty, Field, Modal, Money, PageHeader, Switch } from '../components/ui';
import { AmountInput, ColorSwatches, parseAmount } from '../components/inputs';
import { ACCOUNT_TYPES } from '../lib/defaults';
import { db } from '../db/db';
import { deleteAccount, saveAccount, setAccountArchived } from '../db/repo';
import { accountInUse } from '../lib/ledger';
import type { Account, AccountType } from '../lib/types';
import type { I18nKey } from '../lib/i18n';

export default function Accounts() {
  const { t, data, balances, route, navigate, confirm, toast, errorToast, date, digits } = useApp();
  const [edit, setEdit] = useState<Partial<Account> | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  useEffect(() => {
    if (route.params.new) { setEdit({}); navigate('accounts'); }
  }, [route.params.new, navigate]);
  const list = data.accounts.filter((a) => showArchived || !a.archived).sort((a, b) => a.archived - b.archived);
  const archivedCount = data.accounts.filter((a) => a.archived).length;
  return (
    <>
      <PageHeader title={t('nav_accounts')}>
        <button type="button" className="btn btn-primary" onClick={() => setEdit({})}><Plus size={18} /> {t('new_account')}</button>
      </PageHeader>
      {archivedCount > 0 && (
        <div className="flex items-center gap-3 mb-3 text-[14px]">
          <Switch on={showArchived} onChange={setShowArchived} label={t('show_archived')} />
          <span>{t('show_archived')} ({digits(archivedCount)})</span>
        </div>
      )}
      {!list.length && <Card><Empty /></Card>}
      <div className="grid-auto">
        {list.map((a) => {
          const b = balances.get(a.id) ?? 0;
          const used = accountInUse(a.id, data.txns, data.recurring);
          const icon = ACCOUNT_TYPES.find((x) => x.type === a.type)?.icon;
          return (
            <Card key={a.id} className={a.archived ? 'opacity-60' : ''}>
              <div className="flex items-center gap-3 mb-2">
                <span className="w-11 h-11 rounded-xl grid place-items-center text-[22px] flex-none" style={{ background: `${a.color}26` }}>{icon}</span>
                <div className="flex-1 min-w-0">
                  <b className="block truncate text-[16px]">{a.name}</b>
                  <small className="muted">{t(('acct_' + a.type) as I18nKey)}{a.archived ? ` · ${t('archived')}` : ''}</small>
                </div>
                <i className="w-3 h-3 rounded-full flex-none" style={{ background: a.color }} />
              </div>
              <Money value={b} className={`block text-[22px] font-extrabold my-2 ${b < 0 ? 'exp' : ''}`} />
              {b < 0 && <p className="text-[12.5px] exp flex gap-1 items-start"><TriangleAlert size={15} className="flex-none mt-0.5" />{t('negative_warning')}</p>}
              <p className="muted text-[12.5px] mb-3">
                {t('opening_balance')}: <Money value={a.openingBalance} /> · {t('created')}: {date(a.createdAt)}
              </p>
              {a.description && <p className="text-[13px] mb-3 selectable">{a.description}</p>}
              <div className="flex gap-2 flex-wrap">
                <button type="button" className="btn btn-sm" onClick={() => setEdit(a)}><Pencil size={15} />{t('edit')}</button>
                <button type="button" className="btn btn-sm" onClick={async () => { try { await setAccountArchived(db, a.id, !a.archived); toast(t('saved')); } catch (e) { errorToast(e); } }}>
                  {a.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}{a.archived ? t('restore') : t('archive')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  disabled={used}
                  title={used ? t('err_in_use') : t('delete')}
                  onClick={async () => {
                    if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
                    try { await deleteAccount(db, a.id); toast(t('deleted')); } catch (e) { errorToast(e); }
                  }}
                >
                  <Trash2 size={15} />{t('delete')}
                </button>
              </div>
              {used && <small className="muted block mt-2 text-[12px]">{t('err_in_use')}</small>}
            </Card>
          );
        })}
      </div>
      {edit && <AccountForm initial={edit} onClose={() => setEdit(null)} />}
    </>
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
