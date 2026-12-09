import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Field, Modal, PageHeader, Segmented } from '../components/ui';
import { ColorSwatches, IconPicker } from '../components/inputs';
import { db } from '../db/db';
import { deleteCategory, saveCategory } from '../db/repo';
import type { Category, CategoryKind } from '../lib/types';
import type { I18nKey } from '../lib/i18n';

export default function Categories() {
  const { t, data, catName, confirm, toast, errorToast, digits } = useApp();
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const counts = new Map<string, number>();
  for (const x of data.txns) if (x.categoryId) counts.set(x.categoryId, (counts.get(x.categoryId) ?? 0) + 1);
  const used = (id: string) => (counts.get(id) ?? 0) > 0 || data.recurring.some((r) => r.categoryId === id) || data.budgets.some((b) => b.categoryIds.includes(id));
  const section = (kind: CategoryKind) => (
    <Card>
      <CardHeader title={t(kind === 'income' ? 'income_categories' : 'expense_categories')}>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setEdit({ kind })}><Plus size={15} />{t('new_category')}</button>
      </CardHeader>
      {data.categories.filter((c) => c.kind === kind).map((c) => (
        <div key={c.id} className="row">
          <span className="ic" style={{ background: `${c.color}26` }}>{c.icon}</span>
          <span className="main">
            <b>{catName(c)}</b>
            <small>{c.isDefault ? t('default_cat') : t('custom_cat')} · {t('transactions_count')}: {digits(counts.get(c.id) ?? 0)}</small>
          </span>
          <i className="w-3 h-3 rounded-full flex-none" style={{ background: c.color }} />
          <button type="button" className="btn btn-icon" aria-label={t('edit')} onClick={() => setEdit(c)}><Pencil size={16} /></button>
          {!c.isDefault && (
            <button
              type="button"
              className="btn btn-icon btn-danger"
              aria-label={t('delete')}
              disabled={used(c.id)}
              title={used(c.id) ? t('cat_in_use') : t('delete')}
              onClick={async () => {
                if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
                try { await deleteCategory(db, c.id); toast(t('deleted')); } catch (e) { errorToast(e); }
              }}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      ))}
    </Card>
  );
  return (
    <>
      <PageHeader title={t('nav_categories')} />
      <p className="muted text-[13px] mb-3">{t('transfer_note')} {t('cat_default_nodelete')}</p>
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))' }}>
        {section('expense')}
        {section('income')}
      </div>
      {edit && <CategoryForm initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function CategoryForm({ initial, onClose }: { initial: Partial<Category>; onClose: () => void }) {
  const { t, catName, toast } = useApp();
  const [kind, setKind] = useState<CategoryKind>(initial.kind ?? 'expense');
  const [name, setName] = useState(initial.id ? (initial.name || catName(initial as Category)) : '');
  const [color, setColor] = useState(initial.color ?? '#6a5cf6');
  const [icon, setIcon] = useState(initial.icon ?? '🏷️');
  const [err, setErr] = useState('');
  const save = async () => {
    try {
      const keepDefaultName = initial.isDefault && name.trim() === catName(initial as Category) && !initial.name;
      await saveCategory(db, { ...initial, kind, name: keepDefaultName ? '' : name, color, icon });
      toast(t('saved'));
      onClose();
    } catch (e) {
      const ae = e as { code?: string };
      setErr(t((ae.code ?? 'err_generic') as I18nKey));
    }
  };
  return (
    <Modal
      title={initial.id ? t('edit_category') : t('new_category')}
      onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}
    >
      {!initial.id && (
        <div className="mb-3">
          <Segmented<CategoryKind> value={kind} onChange={setKind} options={[{ value: 'expense', label: t('expense') }, { value: 'income', label: t('income') }]} />
        </div>
      )}
      <Field label={t('name')}><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus /></Field>
      <Field label={t('color')}><ColorSwatches value={color} onChange={setColor} /></Field>
      <Field label={t('icon')}><IconPicker value={icon} onChange={setIcon} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}
