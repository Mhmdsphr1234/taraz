import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, RefreshCw, Server, XCircle } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Empty, Field, PageHeader, ToggleRow } from '../components/ui';
import { db } from '../db/db';
import { AppError, updateSyncSettings } from '../db/repo';
import { resolveConflict, syncNow, testConnection } from '../services/sync';
import { DEFAULT_CATEGORIES } from '../lib/defaults';
import type { I18nKey } from '../lib/i18n';

export function syncErrorText(code: string, t: (k: I18nKey, v?: Record<string, string | number>) => string): string {
  if (code === 'offline') return t('offline');
  if (code === 'currency_mismatch') return t('currency_mismatch');
  if (code === 'unauthorized') return t('sync_fail', { m: '401 – ' + t('token') });
  return t('sync_fail', { m: code });
}

export default function Sync() {
  const { t, sync, lang, digits, toast, num } = useApp();
  const [url, setUrl] = useState(sync.url);
  const [token, setToken] = useState(sync.token);
  const [busy, setBusy] = useState(false);
  const pending = useLiveQuery(() => db.outbox.count(), [], 0);
  const conflicts = useLiveQuery(() => db.conflicts.toArray(), []);
  const log = useLiveQuery(() => db.syncLog.orderBy('at').reverse().limit(20).toArray(), []);
  const fmtTime = (ms: number) => new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(ms);
  const saveCfg = () => updateSyncSettings(db, { url: url.trim(), token: token.trim() });
  const run = async () => {
    setBusy(true);
    try {
      await saveCfg();
      const r = await syncNow(db);
      toast(t('sync_done', { p: digits(r.pushed), l: digits(r.pulled), c: digits(r.conflicts) }), r.conflicts ? 'bad' : 'ok');
    } catch (e) {
      toast(syncErrorText(e instanceof AppError ? e.code : String(e), t), 'bad');
    } finally { setBusy(false); }
  };
  const describe = (rec: Record<string, unknown>) => {
    const parts: string[] = [];
    if (typeof rec.name === 'string' && rec.name) parts.push(rec.name);
    if (typeof rec.key === 'string' && rec.key && !rec.name) parts.push(DEFAULT_CATEGORIES.find((d) => d.key === rec.key)?.[lang] ?? rec.key);
    if (typeof rec.description === 'string' && rec.description) parts.push(rec.description);
    if (typeof rec.amount === 'number') parts.push(num(rec.amount));
    if (typeof rec.date === 'string') parts.push(rec.date);
    if (rec.deleted) parts.push('🗑');
    return parts.join(' · ') || String(rec.id);
  };
  return (
    <>
      <PageHeader title={t('sync_title')} />
      <div className="grid gap-4 mb-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card>
          <CardHeader icon={<Server size={19} />} title={t('nav_sync')} />
          <p className="muted text-[13px]">{t('sync_intro')}</p>
          <Field label={t('server_url')}><input className="input" dir="ltr" placeholder="https://sync.example.com" value={url} onChange={(e) => setUrl(e.target.value)} onBlur={saveCfg} /></Field>
          <Field label={t('token')}><input className="input" dir="ltr" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} onBlur={saveCfg} /></Field>
          <ToggleRow label={t('sync_enable')} on={sync.enabled} onChange={(v) => updateSyncSettings(db, { enabled: v, url: url.trim(), token: token.trim() })} />
          <ToggleRow label={t('sync_auto')} on={sync.auto} onChange={(v) => updateSyncSettings(db, { auto: v })} />
          <div className="flex gap-2 flex-wrap mt-3">
            <button type="button" className="btn" disabled={busy || !url || !token} onClick={async () => {
              setBusy(true);
              try { await saveCfg(); await testConnection(url.trim(), token.trim()); toast(t('sync_ok')); } catch (e) { toast(syncErrorText(e instanceof AppError ? e.code : String(e), t), 'bad'); } finally { setBusy(false); }
            }}>{t('sync_test')}</button>
            <button type="button" className="btn btn-primary" disabled={busy || !url || !token || !sync.enabled} onClick={run}><RefreshCw size={16} className={busy ? 'opacity-60' : ''} />{t('sync_now')}</button>
          </div>
          <div className="text-[13.5px] mt-4 flex flex-col gap-1">
            <span>{t('pending_changes')}: <b>{digits(pending ?? 0)}</b></span>
            <span>{t('last_sync')}: <b>{sync.lastSyncAt ? fmtTime(sync.lastSyncAt) : t('never')}</b></span>
          </div>
        </Card>
        <Card>
          <CardHeader title={`${t('conflicts')} (${digits(conflicts?.length ?? 0)})`} />
          <p className="muted text-[13px]">{t('conflicts_hint')}</p>
          {!conflicts?.length && <Empty />}
          {conflicts?.map((c) => (
            <div key={c.id} className="py-2 border-b border-[var(--line)] text-[13.5px]">
              <div className="muted text-[12px] mb-1">{c.table} · {fmtTime(c.detectedAt)}</div>
              <div>📱 {describe(c.local)}</div>
              <div>☁️ {describe(c.remote)}</div>
              <div className="flex gap-2 mt-2">
                <button type="button" className="btn btn-sm" onClick={() => resolveConflict(db, c.id, 'mine')}>{t('keep_mine')}</button>
                <button type="button" className="btn btn-sm" onClick={() => resolveConflict(db, c.id, 'server')}>{t('keep_server')}</button>
              </div>
            </div>
          ))}
        </Card>
      </div>
      <Card>
        <CardHeader title={t('sync_history')} />
        {!log?.length && <Empty />}
        {log?.map((l) => (
          <div key={l.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] text-[13.5px]">
            {l.ok ? <CheckCircle2 size={17} className="inc flex-none" /> : <XCircle size={17} className="exp flex-none" />}
            <span className="flex-1 min-w-0">{l.ok ? t('sync_done', { p: digits(l.pushed), l: digits(l.pulled), c: digits(l.conflicts) }) : syncErrorText(l.message, t)}</span>
            <span className="muted whitespace-nowrap text-[12px]">{fmtTime(l.at)}</span>
          </div>
        ))}
      </Card>
    </>
  );
}
