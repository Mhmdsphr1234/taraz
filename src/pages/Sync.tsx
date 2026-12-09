import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, Copy, Link2, LogOut, Plus, QrCode, RefreshCw, ScanLine, Server, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Empty, Field, Modal, PageHeader, ToggleRow } from '../components/ui';
import { db } from '../db/db';
import { AppError, updateSyncSettings } from '../db/repo';
import { defaultServerUrl, createSpace, joinLink, joinSpace, leaveSpace, resolveConflict, syncNow, testConnection } from '../services/sync';
import { codeFromText, formatCode, isValidCode } from '../lib/e2e';
import { DEFAULT_CATEGORIES } from '../lib/defaults';
import type { I18nKey } from '../lib/i18n';

type T = (k: I18nKey, v?: Record<string, string | number>) => string;

export function syncErrorText(code: string, t: T): string {
  if (code === 'offline') return t('offline');
  if (code === 'currency_mismatch') return t('currency_mismatch');
  if (code === 'bad_code') return t('sync_err_bad_code');
  if (code === 'decrypt_failed') return t('sync_err_decrypt');
  if (code === 'rate_limited') return t('sync_err_rate');
  if (code === 'unavailable') return t('sync_err_unavailable');
  if (code === 'bad_server' || code === 'http_404') return t('sync_err_server');
  if (code === 'too_large') return t('sync_err_large');
  if (code === 'unauthorized') return t('sync_fail', { m: '401' });
  return t('sync_fail', { m: code });
}

function QrSvg({ text }: { text: string }) {
  // rendered as an <img> (data: URL) instead of injecting markup, so no HTML from strings ever reaches the DOM
  const src = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.createSvgTag({ cellSize: 4, margin: 3, scalable: true }));
  }, [text]);
  return (
    <div className="rounded-xl bg-white p-2 mx-auto" style={{ width: 220, maxWidth: '100%' }}>
      <img src={src} alt="QR" className="block w-full h-auto" style={{ imageRendering: 'pixelated' }} />
    </div>
  );
}

interface Detector { detect(src: CanvasImageSource): Promise<Array<{ rawValue: string }>> }
const canScan = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

function Scanner({ onCode, onClose }: { onCode: (text: string) => void; onClose: () => void }) {
  const { t } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const cb = useRef(onCode);
  cb.current = onCode;
  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stop = false;
    (async () => {
      try {
        const Ctor = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        const det = new Ctor({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stop || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stop || !video.current) return;
          try {
            const r = await det.detect(video.current);
            if (r[0]?.rawValue) { cb.current(r[0].rawValue); return; }
          } catch { /* keep trying */ }
          timer = window.setTimeout(tick, 250);
        };
        tick();
      } catch {
        setErr(t('sync_camera_denied'));
      }
    })();
    return () => { stop = true; window.clearTimeout(timer); stream?.getTracks().forEach((x) => x.stop()); };
  }, [t]);
  return (
    <Modal title={t('sync_scan')} onClose={onClose}>
      <p className="muted text-[13px] mb-2">{t('sync_scan_hint')}</p>
      {err ? <p className="exp text-[13.5px]">{err}</p> : <video ref={video} playsInline muted className="w-full rounded-xl bg-black" style={{ maxHeight: 360 }} />}
    </Modal>
  );
}

export default function Sync() {
  const { t, sync, lang, digits, toast, num, confirm, route } = useApp();
  const [url, setUrl] = useState(sync.url);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [codeOk, setCodeOk] = useState(false);
  const pending = useLiveQuery(() => db.outbox.count(), [], 0);
  const conflicts = useLiveQuery(() => db.conflicts.toArray(), []);
  const log = useLiveQuery(() => db.syncLog.orderBy('at').reverse().limit(20).toArray(), []);
  const fmtTime = (ms: number) => new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(ms);
  const on = !!(sync.enabled && sync.code);
  const errText = (e: unknown) => syncErrorText(e instanceof AppError ? e.code : String((e as Error)?.message ?? e), t);

  // "…#/sync?join=CODE" (from a scanned QR code) pre-fills the join field
  useEffect(() => { if (route.params.join && !on) setJoinCode(codeFromText(route.params.join)); }, [route.params.join, on]);
  useEffect(() => { let live = true; isValidCode(joinCode).then((v) => live && setCodeOk(v)); return () => { live = false; }; }, [joinCode]);

  const guard = async (fn: () => Promise<void>) => {
    if (busy) return;
    if (!navigator.onLine) { toast(t('sync_needs_online'), 'bad'); return; }
    setBusy(true);
    try { await fn(); } catch (e) { toast(errText(e), 'bad'); } finally { setBusy(false); }
  };
  const create = () => guard(async () => {
    await createSpace(db, undefined, url.trim());
    setShowCode(true);
    toast(t('sync_created'));
  });
  const join = (text = joinCode) => guard(async () => {
    const code = codeFromText(text);
    if (!(await isValidCode(code))) throw new AppError('bad_code');
    if (!(await confirm({ title: t('sync_join'), message: t('sync_join_confirm'), confirmLabel: t('sync_join') }))) return;
    const r = await joinSpace(db, code, undefined, url.trim());
    setJoinCode('');
    toast(t(r.mode === 'replaced' ? 'sync_joined_replaced' : 'sync_joined_merged'));
  });
  const run = () => guard(async () => {
    const r = await syncNow(db);
    toast(t('sync_done', { p: digits(r.pushed), l: digits(r.pulled), c: digits(r.conflicts) }), r.conflicts || r.rejected ? 'bad' : 'ok');
  });
  const leave = async (deleteRemote: boolean) => {
    const ok = await confirm({ title: t(deleteRemote ? 'sync_delete_remote' : 'sync_leave'), message: t(deleteRemote ? 'sync_delete_confirm' : 'sync_leave_confirm'), danger: true });
    if (!ok) return;
    if (deleteRemote) await guard(async () => { await leaveSpace(db, { deleteRemote: true }); toast(t('sync_left')); });
    else { await leaveSpace(db); toast(t('sync_left')); }
    setShowCode(false);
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
  const logText = (l: { ok: boolean; pushed: number; pulled: number; conflicts: number; message: string }) => {
    if (!l.ok) return syncErrorText(l.message, t);
    const base = t('sync_done', { p: digits(l.pushed), l: digits(l.pulled), c: digits(l.conflicts) });
    const m = /^rejected:(\d+):(.*)$/.exec(l.message);
    return m ? `${base} – ${t('sync_rejected', { n: digits(m[1]), m: m[2] })}` : base;
  };

  return (
    <>
      <PageHeader title={t('sync_title')} />
      <div className="grid gap-4 mb-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card>
          <CardHeader icon={<ShieldCheck size={19} />} title={on ? t('sync_on_state') : t('nav_sync')} />
          <p className="muted text-[13px]">{t('sync_intro')}</p>
          {!on ? (
            <>
              <p className="text-[13.5px] mt-3 font-semibold">{t('sync_off_state')}</p>
              <div className="mt-4">
                <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={create}><Plus size={17} />{t('sync_create')}</button>
                <p className="muted text-[12.5px] mt-1">{t('sync_create_hint')}</p>
              </div>
              <div className="mt-5">
                <Field label={t('sync_code')} hint={t('sync_join_hint')}>
                  <input className="input" dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-…" value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.includes('join=') ? codeFromText(e.target.value) : e.target.value.toUpperCase())} style={{ fontFamily: 'monospace', letterSpacing: 1 }} />
                </Field>
                <div className="flex gap-2 flex-wrap">
                  <button type="button" className="btn btn-primary" disabled={busy || !codeOk} onClick={() => join()}><Link2 size={16} />{t('sync_join')}</button>
                  <button type="button" className="btn" disabled={busy} onClick={() => (canScan() ? setScanning(true) : toast(t('sync_scan_unsupported'), 'bad'))}><ScanLine size={16} />{t('sync_scan')}</button>
                </div>
              </div>
            </>
          ) : (
            <>
              <ToggleRow label={t('sync_auto')} on={sync.auto} onChange={(v) => updateSyncSettings(db, { auto: v })} />
              <div className="flex gap-2 flex-wrap mt-3">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={run}><RefreshCw size={16} className={busy ? 'opacity-60' : ''} />{t('sync_now')}</button>
                <button type="button" className="btn" onClick={() => setShowCode((v) => !v)}><QrCode size={16} />{showCode ? t('sync_hide_code') : t('sync_show_code')}</button>
              </div>
              {showCode && (
                <div className="mt-4 flex flex-col gap-3">
                  <QrSvg text={joinLink(sync.code)} />
                  <div dir="ltr" className="text-center font-bold text-[17px]" style={{ fontFamily: 'monospace', letterSpacing: 1.5, wordBreak: 'break-all' }}>{formatCode(sync.code)}</div>
                  <button type="button" className="btn btn-sm mx-auto" onClick={async () => { try { await navigator.clipboard.writeText(formatCode(sync.code)); toast(t('copied')); } catch { /* clipboard blocked */ } }}><Copy size={15} />{t('copy_code')}</button>
                  <p className="muted text-[12.5px]">{t('sync_code_warning')}</p>
                </div>
              )}
              <div className="text-[13.5px] mt-4 flex flex-col gap-1">
                <span>{t('pending_changes')}: <b>{digits(pending ?? 0)}</b></span>
                <span>{t('last_sync')}: <b>{sync.lastSyncAt ? fmtTime(sync.lastSyncAt) : t('never')}</b></span>
              </div>
              <div className="flex gap-2 flex-wrap mt-4">
                <button type="button" className="btn btn-sm" onClick={() => leave(false)}><LogOut size={15} />{t('sync_leave')}</button>
                <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => leave(true)}><Trash2 size={15} />{t('sync_delete_remote')}</button>
              </div>
            </>
          )}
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
      <Card className="mb-4">
        <CardHeader title={t('sync_history')} />
        {!log?.length && <Empty />}
        {log?.map((l) => (
          <div key={l.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] text-[13.5px]">
            {l.ok ? <CheckCircle2 size={17} className="inc flex-none" /> : <XCircle size={17} className="exp flex-none" />}
            <span className="flex-1 min-w-0">{logText(l)}</span>
            <span className="muted whitespace-nowrap text-[12px]">{fmtTime(l.at)}</span>
          </div>
        ))}
      </Card>
      <Card>
        <details>
          <summary className="cursor-pointer font-semibold flex items-center gap-2"><Server size={17} />{t('sync_advanced')}</summary>
          <Field label={t('server_url')} hint={t('server_url_hint', { u: defaultServerUrl() })}>
            <input className="input" dir="ltr" placeholder={defaultServerUrl()} value={url} disabled={on} onChange={(e) => setUrl(e.target.value)} onBlur={() => updateSyncSettings(db, { url: url.trim() })} />
          </Field>
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => guard(async () => { await testConnection(url.trim()); toast(t('sync_ok')); })}>{t('sync_test')}</button>
        </details>
      </Card>
      {scanning && <Scanner onClose={() => setScanning(false)} onCode={(text) => { setScanning(false); const c = codeFromText(text); setJoinCode(c); void join(c); }} />}
    </>
  );
}
