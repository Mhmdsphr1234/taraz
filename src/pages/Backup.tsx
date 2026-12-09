import { useRef, useState } from 'react';
import { Download, FileText, Lock, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Empty, Field, Modal, PageHeader, Segmented } from '../components/ui';
import { db } from '../db/db';
import { createRestorePoint, exportBackup, importBackup, restoreFromPoint, updateSettings } from '../db/repo';
import { parseBackup } from '../lib/backupSchema';
import { decryptText, encryptText, isEncryptedEnvelope } from '../lib/crypto';
import { downloadBlob, readFileText, stamp } from '../services/download';
import { txnCsv } from '../services/exports';
import type { I18nKey } from '../lib/i18n';

export default function Backup() {
  const { t, settings, data, lang, currency, confirm, toast, errorToast, digits } = useApp();
  const points = useLiveQuery(() => db.backups.orderBy('createdAt').reverse().toArray(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [encOpen, setEncOpen] = useState(false);
  const [decrypt, setDecrypt] = useState<unknown>(null);

  const doImport = async (raw: unknown) => {
    const parsed = parseBackup(raw);
    if (!parsed.ok) return toast(t('invalid_backup'), 'bad');
    const a = parsed.backup.data.accounts.filter((x) => !x.deleted).length;
    const tx = parsed.backup.data.transactions.filter((x) => !x.deleted).length;
    if (!(await confirm({ message: t('import_preview', { a: digits(a), t: digits(tx) }), danger: true, confirmLabel: t('restore') }))) return;
    try { await importBackup(db, raw); toast(t('import_done')); } catch (e) { errorToast(e); }
  };

  const onFile = async (f: File) => {
    let raw: unknown;
    try { raw = JSON.parse(await readFileText(f)); } catch { return toast(t('invalid_backup'), 'bad'); }
    if (isEncryptedEnvelope(raw)) setDecrypt(raw);
    else await doImport(raw);
  };

  return (
    <>
      <PageHeader title={t('backup_title')} />
      <div className="grid gap-4 mb-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card>
          <CardHeader icon={<Download size={19} />} title={t('download')} />
          <div className="flex flex-col gap-2">
            <button type="button" className="btn justify-start" onClick={async () => {
              try { const b = await exportBackup(db); downloadBlob(JSON.stringify(b, null, 1), `taraz-backup_${stamp()}.json`, 'application/json'); toast(t('done')); } catch (e) { errorToast(e); }
            }}><Download size={17} />{t('export_json')}</button>
            <button type="button" className="btn justify-start" onClick={() => setEncOpen(true)}><Lock size={17} />{t('export_encrypted')}</button>
            <button type="button" className="btn justify-start" onClick={() => {
              downloadBlob(txnCsv(data.txns, { lang, currency: currency!, accounts: data.accounts, categories: data.categories }), `taraz-transactions_${stamp()}.csv`, 'text/csv;charset=utf-8');
              toast(t('done'));
            }}><FileText size={17} />{t('csv_transactions')}</button>
          </div>
        </Card>
        <Card>
          <CardHeader icon={<Upload size={19} />} title={t('import_file')} />
          <p className="muted text-[13px]">{t('import_hint')}</p>
          <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}><Upload size={17} />{t('import_file')}</button>
          <input ref={fileRef} type="file" accept=".json,application/json,.txt" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
        </Card>
      </div>
      <Card>
        <CardHeader icon={<RotateCcw size={19} />} title={t('restore_points')}>
          <button type="button" className="btn btn-sm" onClick={async () => { await createRestorePoint(db, 'manual'); toast(t('saved')); }}><Save size={15} />{t('create_point')}</button>
        </CardHeader>
        <Field label={t('auto_backup')}>
          <Segmented value={settings.autoBackup} onChange={(v) => updateSettings(db, { autoBackup: v })} options={[{ value: 'off', label: t('auto_off') }, { value: 'daily', label: t('auto_daily') }, { value: 'weekly', label: t('auto_weekly') }]} />
        </Field>
        <p className="muted text-[12.5px]">{t('restore_points_hint')}</p>
        {!points?.length && <Empty />}
        {points?.map((p) => (
          <div key={p.id} className="flex items-center gap-2 py-2.5 border-b border-[var(--line)] flex-wrap">
            <div className="flex-1 min-w-0">
              <b className="block text-[14px]">{new Intl.DateTimeFormat(lang === 'fa' ? (settings.digits === 'latin' ? 'fa-IR-u-ca-persian-nu-latn' : 'fa-IR-u-ca-persian') : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(p.createdAt)}</b>
              <small className="muted">{t(('reason_' + p.reason) as I18nKey)} · {digits(p.counts.accounts)} {t('nav_accounts')} · {digits(p.counts.transactions)} {t('nav_transactions')} · {digits(Math.ceil(p.size / 1024))} KB</small>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => downloadBlob(p.json, `taraz-restore-point_${new Date(p.createdAt).toISOString().slice(0, 16).replace(':', '')}.json`, 'application/json')}><Download size={15} /></button>
            <button type="button" className="btn btn-sm" onClick={async () => {
              if (!(await confirm({ message: t('restore_confirm'), danger: true, confirmLabel: t('restore') }))) return;
              try { await restoreFromPoint(db, p.id); toast(t('import_done')); } catch (e) { errorToast(e); }
            }}><RotateCcw size={15} />{t('restore')}</button>
            <button type="button" className="btn btn-sm btn-danger" aria-label={t('delete')} onClick={async () => {
              if (await confirm({ message: t('are_you_sure'), danger: true, confirmLabel: t('delete') })) await db.backups.delete(p.id);
            }}><Trash2 size={15} /></button>
          </div>
        ))}
      </Card>
      {encOpen && <EncryptForm onClose={() => setEncOpen(false)} />}
      {decrypt !== null && <DecryptForm env={decrypt} onClose={() => setDecrypt(null)} onPlain={async (raw) => { setDecrypt(null); await doImport(raw); }} />}
    </>
  );
}

function EncryptForm({ onClose }: { onClose: () => void }) {
  const { t, toast, errorToast } = useApp();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (a.length < 6) return setErr(t('password_short'));
    if (a !== b) return setErr(t('secret_mismatch'));
    setBusy(true);
    try {
      const env = await encryptText(JSON.stringify(await exportBackup(db)), a);
      downloadBlob(JSON.stringify(env), `taraz-backup-encrypted_${stamp()}.json`, 'application/json');
      toast(t('done'));
      onClose();
    } catch (e) { errorToast(e); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('export_encrypted')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" disabled={busy} onClick={go}>{t('download')}</button></>}>
      <p className="muted text-[13px]">{t('encrypt_hint')}</p>
      <Field label={t('password')}><input className="input" type="password" autoComplete="new-password" dir="ltr" value={a} onChange={(e) => setA(e.target.value)} /></Field>
      <Field label={t('password_repeat')}><input className="input" type="password" autoComplete="new-password" dir="ltr" value={b} onChange={(e) => setB(e.target.value)} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}

function DecryptForm({ env, onClose, onPlain }: { env: unknown; onClose: () => void; onPlain: (raw: unknown) => void }) {
  const { t } = useApp();
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      if (!isEncryptedEnvelope(env)) throw new Error('bad');
      onPlain(JSON.parse(await decryptText(env, p)));
    } catch { setErr(t('bad_password')); } finally { setBusy(false); }
  };
  return (
    <Modal title={t('decrypt_title')} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" disabled={busy} onClick={go}>{t('unlock')}</button></>}>
      <Field label={t('password')}><input className="input" type="password" dir="ltr" value={p} onChange={(e) => setP(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && go()} /></Field>
      <p className="err">{err}</p>
    </Modal>
  );
}
