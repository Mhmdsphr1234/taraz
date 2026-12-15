import { useEffect, useState } from 'react';
import { CloudUpload, KeyRound, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Field, Modal, PageHeader, Segmented, ToggleRow } from '../components/ui';
import { db, requestPersistence } from '../db/db';
import { convertCurrency, eraseAll, updateSettings } from '../db/repo';
import { hashSecret, verifySecret } from '../lib/crypto';
import { normalizeDigits } from '../lib/money';
import type { Settings as S } from '../lib/types';
import type { I18nKey } from '../lib/i18n';
import { readBubbleEnv, resolveBubble, type BubbleFallback, type BubbleStyle } from '../lib/appearance';

const FALLBACK_KEY: Record<BubbleFallback, I18nKey> = {
  unsupported: 'bubble_fb_unsupported',
  'low-end': 'bubble_fb_low_end',
  'reduced-motion': 'bubble_fb_reduced_motion',
  'reduced-transparency': 'bubble_fb_reduced_transparency'
};

/** Settings › appearance › bubble style, with a note when this device tones the chosen style down. */
function BubbleField({ value, onChange }: { value: BubbleStyle; onChange: (v: BubbleStyle) => void }) {
  const { t } = useApp();
  const fb = resolveBubble(value, readBubbleEnv()).fallback;
  return (
    <Field label={t('bubble_style')} hint={t('bubble_hint')}>
      <Segmented<BubbleStyle>
        value={value}
        onChange={onChange}
        label={t('bubble_style')}
        options={[{ value: 'solid', label: t('bubble_solid') }, { value: 'blur', label: t('bubble_blur') }, { value: 'glass', label: t('bubble_glass') }]}
      />
      {fb && <small className="bub-note" role="note">{t(FALLBACK_KEY[fb])}</small>}
    </Field>
  );
}

export default function Settings() {
  const { t, settings, currency, data, catName, confirm, toast, errorToast, navigate, lang } = useApp();
  const [name, setName] = useState(settings.userName);
  const [storage, setStorage] = useState<'persisted' | 'not-persisted' | 'unavailable' | null>(null);
  const [lockForm, setLockForm] = useState<'set' | 'remove' | null>(null);
  const [erase, setErase] = useState(false);
  useEffect(() => { requestPersistence().then(setStorage); }, []);
  useEffect(() => setName(settings.userName), [settings.userName]);
  const set = (p: Partial<S>) => updateSettings(db, p).catch(errorToast);
  const other = currency === 'toman' ? 'rial' : 'toman';
  const convert = async () => {
    const ok = await confirm({ message: `${t('convert_confirm', { a: t(currency!), b: t(other) })}\n${t('convert_hint')}`, confirmLabel: t('convert_to', { c: t(other) }) });
    if (!ok) return;
    try { await convertCurrency(db, currency === 'toman' ? 'toRial' : 'toToman'); toast(t('converted')); } catch (e) { errorToast(e); }
  };
  return (
    <>
      <PageHeader title={t('nav_settings')} />
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card>
          <CardHeader title={t('nav_settings')} />
          <Field label={t('user_name')}>
            <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={() => set({ userName: name.trim() })} />
          </Field>
          <Field label={t('language')}>
            <Segmented value={settings.lang} onChange={(v) => set({ lang: v })} options={[{ value: 'fa', label: 'فارسی' }, { value: 'en', label: 'English' }]} />
          </Field>
          <h4 className="set-sub">{t('appearance')}</h4>
          <Field label={t('theme')}>
            <Segmented value={settings.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'light', label: t('light') }, { value: 'dark', label: t('dark') }, { value: 'system', label: t('system') }]} />
          </Field>
          <Field label={t('accent')}>
            <Segmented value={settings.accent} onChange={(v) => set({ accent: v })} options={[{ value: 'emerald', label: t('emerald') }, { value: 'purple', label: t('purple') }, { value: 'orange', label: t('orange') }]} />
          </Field>
          <BubbleField value={settings.bubbleStyle} onChange={(v) => set({ bubbleStyle: v })} />
          {lang === 'fa' && (
            <Field label={t('digits')}>
              <Segmented value={settings.digits} onChange={(v) => set({ digits: v })} options={[{ value: 'locale', label: t('digits_locale') }, { value: 'latin', label: t('digits_latin') }]} />
            </Field>
          )}
          <Field label={t('date_format')}>
            <Segmented value={settings.dateStyle} onChange={(v) => set({ dateStyle: v })} options={[{ value: 'long', label: t('date_long') }, { value: 'short', label: t('date_short') }]} />
          </Field>
          <Field label={t('default_account')}>
            <select className="select" value={settings.defaultAccountId} onChange={(e) => set({ defaultAccountId: e.target.value })}>
              <option value="">{t('default_account_first')}</option>
              {data.accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label={t('default_exp_cat')}>
            <select className="select" value={settings.defaultExpenseCategoryId} onChange={(e) => set({ defaultExpenseCategoryId: e.target.value })}>
              {data.categories.filter((c) => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.icon} {catName(c)}</option>)}
            </select>
          </Field>
          <Field label={t('default_inc_cat')}>
            <select className="select" value={settings.defaultIncomeCategoryId} onChange={(e) => set({ defaultIncomeCategoryId: e.target.value })}>
              {data.categories.filter((c) => c.kind === 'income').map((c) => <option key={c.id} value={c.id}>{c.icon} {catName(c)}</option>)}
            </select>
          </Field>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title={`${t('currency')}: ${currency ? t(currency) : ''}`} />
            <p className="muted text-[13px]">{t('convert_hint')}</p>
            <button type="button" className="btn" onClick={convert}>{t('convert_to', { c: t(other) })}</button>
          </Card>
          <Card>
            <CardHeader icon={<ShieldCheck size={19} />} title={t('security')} />
            <p className="muted text-[13px]">{t('lock_hint')}</p>
            {settings.lockEnabled ? (
              <>
                <ToggleRow label={t('lock_on_hide')} on={settings.lockOnHide} onChange={(v) => set({ lockOnHide: v })} />
                <div className="flex gap-2 flex-wrap mt-2">
                  <button type="button" className="btn btn-sm" onClick={() => setLockForm('set')}><KeyRound size={15} />{t('lock_change')}</button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => setLockForm('remove')}>{t('lock_remove')}</button>
                </div>
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setLockForm('set')}><KeyRound size={16} />{t('lock_set')}</button>
            )}
          </Card>
          <Card>
            <CardHeader title={t('storage')} />
            <p className={`text-[13.5px] ${storage === 'unavailable' ? 'exp' : storage === 'persisted' ? 'inc' : 'muted'}`}>
              {storage === 'persisted' ? t('storage_persisted') : storage === 'unavailable' ? t('storage_unavailable') : storage ? t('storage_not_persisted') : '…'}
            </p>
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="btn btn-sm" onClick={() => navigate('backup')}><CloudUpload size={15} />{t('nav_backup')}</button>
              <button type="button" className="btn btn-sm" onClick={() => navigate('sync')}><RefreshCw size={15} />{t('nav_sync')}</button>
            </div>
          </Card>
          <Card>
            <CardHeader icon={<RefreshCw size={19} />} title={t('updates')} />
            <p className="muted text-[13px] leading-6">{t('update_privacy')}</p>
            <button type="button" className="btn" onClick={() => navigate('about')}><RefreshCw size={16} />{t('check_updates')}</button>
          </Card>
          <Card>
            <CardHeader title={t('data_management')} />
            <button type="button" className="btn btn-danger" onClick={() => setErase(true)}><Trash2 size={16} />{t('erase_all')}</button>
          </Card>
        </div>
      </div>
      {lockForm && <LockForm mode={lockForm} onClose={() => setLockForm(null)} />}
      {erase && <EraseForm onClose={() => setErase(false)} />}
    </>
  );
}

function LockForm({ mode, onClose }: { mode: 'set' | 'remove'; onClose: () => void }) {
  const { t, settings, toast } = useApp();
  const [kind, setKind] = useState<S['lockKind']>(settings.lockKind);
  const [current, setCurrent] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [err, setErr] = useState('');
  const save = async () => {
    if (settings.lockEnabled && !(await verifySecret(normalizeDigits(current), settings.lockSalt, settings.lockHash))) return setErr(t('wrong_secret'));
    if (mode === 'remove') {
      await updateSettings(db, { lockEnabled: false, lockHash: '', lockSalt: '' });
      toast(t('saved'));
      return onClose();
    }
    const v = normalizeDigits(a);
    if (kind === 'pin' && !/^\d{4,8}$/.test(v)) return setErr(t('pin_invalid'));
    if (kind === 'password' && v.length < 6) return setErr(t('password_short'));
    if (v !== normalizeDigits(b)) return setErr(t('secret_mismatch'));
    const h = await hashSecret(v);
    await updateSettings(db, { lockEnabled: true, lockKind: kind, lockSalt: h.salt, lockHash: h.hash });
    toast(t('saved'));
    onClose();
  };
  const input = (v: string, s: (x: string) => void, label: I18nKey, k = kind) => (
    <Field label={t(label)}>
      <input className="input" type="password" inputMode={k === 'pin' ? 'numeric' : 'text'} autoComplete="new-password" value={v} onChange={(e) => s(e.target.value)} dir="ltr" />
    </Field>
  );
  return (
    <Modal title={mode === 'remove' ? t('lock_remove') : t('lock_set')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      {settings.lockEnabled && input(current, setCurrent, 'unlock', settings.lockKind)}
      {mode === 'set' && (
        <>
          <div className="mb-3"><Segmented value={kind} onChange={setKind} options={[{ value: 'pin', label: t('lock_kind_pin') }, { value: 'password', label: t('lock_kind_password') }]} /></div>
          {input(a, setA, 'new_secret')}
          {input(b, setB, 'repeat_secret')}
        </>
      )}
      <p className="err">{err}</p>
    </Modal>
  );
}

function EraseForm({ onClose }: { onClose: () => void }) {
  const { t, toast, errorToast } = useApp();
  const [v, setV] = useState('');
  return (
    <Modal title={t('erase_all')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
        <button type="button" className="btn btn-primary" style={{ background: 'var(--exp)', color: '#fff' }} disabled={v.trim() !== t('erase_word')} onClick={async () => {
          try { await eraseAll(db); toast(t('erased')); onClose(); } catch (e) { errorToast(e); }
        }}>{t('erase_all')}</button></>}>
      <p className="leading-7">{t('erase_confirm')}</p>
      <input className="input" value={v} onChange={(e) => setV(e.target.value)} placeholder={t('erase_word')} autoFocus />
    </Modal>
  );
}
