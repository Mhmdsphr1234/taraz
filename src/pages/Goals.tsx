import { useRef, useState } from 'react';
import { ImagePlus, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, Empty, Field, Modal, Money, PageHeader, ProgressBar, Segmented } from '../components/ui';
import { AmountInput, ColorSwatches, DateInput, parseAmount } from '../components/inputs';
import { db } from '../db/db';
import { addGoalEntry, deleteGoal, deleteGoalEntry, goalSaved, saveGoal } from '../db/repo';
import { diffDays } from '../lib/dates';
import type { Goal, GoalEntry } from '../lib/types';
import type { I18nKey } from '../lib/i18n';

/** Resize a picked image to at most 640px and re-encode as JPEG, so it is small enough to store and sync. */
async function resizeImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const scale = Math.min(1, 640 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function Goals() {
  const { t, data, today, date, digits, confirm, toast, errorToast } = useApp();
  const [edit, setEdit] = useState<Partial<Goal> | null>(null);
  const [entry, setEntry] = useState<{ goal: Goal; kind: GoalEntry['kind'] } | null>(null);
  const [showEntries, setShowEntries] = useState<string | null>(null);
  return (
    <>
      <PageHeader title={t('nav_goals')}>
        <button type="button" className="btn btn-primary" onClick={() => setEdit({})}><Plus size={18} /> {t('new_goal')}</button>
      </PageHeader>
      <p className="muted text-[13px] mb-3">{t('goal_note')}</p>
      {!data.goals.length && <Card><Empty /></Card>}
      <div className="grid-auto">
        {data.goals.map((g) => {
          const saved = goalSaved(data.goalEntries, g.id);
          const ratio = g.target ? saved / g.target : 0;
          const img = g.imageId ? data.images.get(g.imageId) : undefined;
          const left = g.targetDate ? diffDays(today, g.targetDate) : null;
          const entries = data.goalEntries.filter((e) => e.goalId === g.id).sort((a, b) => (a.date < b.date ? 1 : -1));
          return (
            <Card key={g.id}>
              <div className="goal-img mb-3" style={img ? { backgroundImage: `url(${img})` } : { background: `linear-gradient(135deg, ${g.color}66, ${g.color}11)` }} aria-hidden="true">
                {!img && '🎯'}
              </div>
              <div className="flex items-center gap-2">
                <b className="flex-1 text-[17px] truncate">{g.name}</b>
                {ratio >= 1 ? <span className="badge good">{t('goal_reached')}</span> : <span className="font-bold">{digits(Math.round(ratio * 100))}%</span>}
              </div>
              {g.description && <p className="muted text-[13px] selectable">{g.description}</p>}
              <div className="my-2"><ProgressBar ratio={ratio} color={ratio >= 1 ? 'var(--inc)' : g.color} /></div>
              <div className="text-[13.5px]"><Money value={saved} className="font-bold" /> <span className="muted">{t('of')}</span> <Money value={g.target} /></div>
              {g.targetDate && (
                <div className="muted text-[12.5px] mt-1">
                  {t('target_date')}: {date(g.targetDate)}{left !== null && left >= 0 && ratio < 1 ? ` · ${t('days_left', { n: digits(left) })}` : ''}
                </div>
              )}
              <div className="flex gap-2 flex-wrap mt-3">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setEntry({ goal: g, kind: 'deposit' })}><Plus size={15} />{t('contribute')}</button>
                <button type="button" className="btn btn-sm" disabled={saved <= 0} onClick={() => setEntry({ goal: g, kind: 'withdraw' })}><Minus size={15} />{t('withdraw')}</button>
                <button type="button" className="btn btn-sm" onClick={() => setEdit(g)}><Pencil size={15} />{t('edit')}</button>
                {entries.length > 0 && <button type="button" className="btn btn-sm" onClick={() => setShowEntries(showEntries === g.id ? null : g.id)}>{t('history')} ({digits(entries.length)})</button>}
                <button type="button" className="btn btn-sm btn-danger" aria-label={t('delete')} onClick={async () => {
                  if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
                  try { await deleteGoal(db, g.id); toast(t('deleted')); } catch (e) { errorToast(e); }
                }}><Trash2 size={15} /></button>
              </div>
              {showEntries === g.id && (
                <div className="mt-3">
                  {entries.map((e) => (
                    <div key={e.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] text-[13.5px]">
                      <span className={e.kind === 'deposit' ? 'inc' : 'muted'}>{e.kind === 'deposit' ? '+' : '-'}</span>
                      <Money value={e.amount} className="font-bold" />
                      <span className="muted flex-1 truncate">{date(e.date)} {e.note && `· ${e.note}`}</span>
                      <button type="button" className="btn btn-icon !w-8 !h-8 !min-h-8" aria-label={t('delete')} onClick={async () => {
                        if (!(await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') }))) return;
                        try { await deleteGoalEntry(db, e.id); toast(t('deleted')); } catch (er) { errorToast(er); }
                      }}><X size={14} /></button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
      {edit && <GoalForm initial={edit} onClose={() => setEdit(null)} />}
      {entry && <EntryForm goal={entry.goal} kind={entry.kind} onClose={() => setEntry(null)} />}
    </>
  );
}

function GoalForm({ initial, onClose }: { initial: Partial<Goal>; onClose: () => void }) {
  const { t, num, data, toast } = useApp();
  const [name, setName] = useState(initial.name ?? '');
  const [target, setTarget] = useState(initial.target ? num(initial.target) : '');
  const [targetDate, setTargetDate] = useState<string | null>(initial.targetDate ?? '');
  const [desc, setDesc] = useState(initial.description ?? '');
  const [color, setColor] = useState(initial.color ?? '#6a5cf6');
  const [image, setImage] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const current = image === undefined ? (initial.imageId ? data.images.get(initial.imageId) : undefined) : image ?? undefined;
  const save = async () => {
    const a = parseAmount(target);
    if (!a.ok) return setErr(t(('err_amount_' + a.error) as I18nKey));
    if (targetDate === null) return setErr(t('err_date'));
    try {
      await saveGoal(db, { ...initial, name, target: a.value, targetDate, description: desc, color }, image);
      toast(t('saved'));
      onClose();
    } catch (e) {
      setErr(t(((e as { code?: string }).code ?? 'err_generic') as I18nKey));
    }
  };
  return (
    <Modal title={initial.id ? t('edit_goal') : t('new_goal')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <Field label={t('name')}><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus /></Field>
      <Field label={t('target_amount')}><AmountInput value={target} onChange={setTarget} /></Field>
      <Field label={`${t('target_date')} (${t('optional')})`}><DateInput value={targetDate ?? ''} onChange={setTargetDate} optional /></Field>
      <Field label={t('description')}><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} /></Field>
      <Field label={t('color')}><ColorSwatches value={color} onChange={setColor} /></Field>
      <div className="field">
        <span className="block text-[12.5px] muted mb-1">{t('image')} ({t('optional')})</span>
        {current && <div className="goal-img mb-2" style={{ backgroundImage: `url(${current})` }} />}
        <div className="flex gap-2">
          <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}><ImagePlus size={15} />{t('choose_image')}</button>
          {current && <button type="button" className="btn btn-sm btn-danger" onClick={() => setImage(null)}><X size={15} />{t('remove_image')}</button>}
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) { try { setImage(await resizeImage(f)); } catch { setErr(t('err_generic')); } }
          e.target.value = '';
        }} />
      </div>
      <p className="err">{err}</p>
    </Modal>
  );
}

function EntryForm({ goal, kind: k0, onClose }: { goal: Goal; kind: GoalEntry['kind']; onClose: () => void }) {
  const { t, today, toast } = useApp();
  const [kind, setKind] = useState(k0);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState<string | null>(today);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const save = async () => {
    const a = parseAmount(amount);
    if (!a.ok) return setErr(t(('err_amount_' + a.error) as I18nKey));
    if (!date) return setErr(t('err_date'));
    try {
      await addGoalEntry(db, { goalId: goal.id, kind, amount: a.value, date, note });
      toast(t('saved'));
      onClose();
    } catch (e) {
      setErr(t(((e as { code?: string }).code ?? 'err_generic') as I18nKey));
    }
  };
  return (
    <Modal title={goal.name} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <div className="mb-3"><Segmented value={kind} onChange={setKind} options={[{ value: 'deposit', label: t('contribute') }, { value: 'withdraw', label: t('withdraw') }]} /></div>
      <Field label={t('amount')}><AmountInput value={amount} onChange={setAmount} autoFocus /></Field>
      <Field label={t('date')}><DateInput value={date ?? ''} onChange={setDate} /></Field>
      <Field label={t('note')}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}
