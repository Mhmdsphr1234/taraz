import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './hooks/app';
import { Hosts, Shell } from './components/Shell';
import { TxnForm } from './components/TxnForm';
import Dashboard from './pages/Dashboard';
import Setup from './pages/Setup';
import Lock from './pages/Lock';
import { liveQuery } from 'dexie';
import { db, requestPersistence } from './db/db';
import { maybeAutoBackup, processRecurring, getSyncSettings, AppError } from './db/repo';
import { syncNow } from './services/sync';
import { initPwa } from './services/pwa';
import { initNativeBack, setNativeTheme } from './services/native';
import { resolveBubble, readBubbleEnv } from './lib/appearance';
import { isDarkTheme } from './components/Shell';
import { checkForUpdate, currentPlatform, dailyCheckDue } from './services/updates';
import { APP_VERSION, updateSettings } from './db/repo';

const Accounts = lazy(() => import('./pages/Accounts'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Budgets = lazy(() => import('./pages/Budgets'));
const Goals = lazy(() => import('./pages/Goals'));
const Debts = lazy(() => import('./pages/Debts'));
const Recurring = lazy(() => import('./pages/Recurring'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Reports = lazy(() => import('./pages/Reports'));
const Categories = lazy(() => import('./pages/Categories'));
const Settings = lazy(() => import('./pages/Settings'));
const Backup = lazy(() => import('./pages/Backup'));
const SyncPage = lazy(() => import('./pages/Sync'));
const About = lazy(() => import('./pages/About'));

function Page() {
  const { route } = useApp();
  switch (route.page) {
    case 'accounts': return <Accounts />;
    case 'transactions': return <Transactions />;
    case 'budgets': return <Budgets />;
    case 'goals': return <Goals />;
    case 'debts': return <Debts />;
    case 'recurring': return <Recurring />;
    case 'calendar': return <Calendar />;
    case 'reports': return <Reports />;
    case 'categories': return <Categories />;
    case 'settings': return <Settings />;
    case 'backup': return <Backup />;
    case 'sync': return <SyncPage />;
    case 'about': return <About />;
    default: return <Dashboard />;
  }
}

/** Applies language, direction, theme, accent and bubble style to <html>. */
function useDocumentSettings() {
  const { settings } = useApp();
  useEffect(() => {
    const d = document.documentElement;
    const apply = () => {
      d.lang = settings.lang;
      d.dir = settings.lang === 'fa' ? 'rtl' : 'ltr';
      const dark = isDarkTheme(settings.theme);
      d.dataset.theme = dark ? 'dark' : 'light';
      d.dataset.accent = settings.accent;
      const b = resolveBubble(settings.bubbleStyle, readBubbleEnv());
      d.dataset.bubble = b.look;
      d.dataset.backdrop = b.backdrop ? 'on' : 'off';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#070c18' : '#f6f5f1');
      void setNativeTheme(dark);
      document.title = settings.lang === 'fa' ? 'تراز – مدیریت هوشمند مالی' : 'Taraz – Smart money management';
    };
    apply();
    const queries = ['(prefers-color-scheme: dark)', '(prefers-reduced-transparency: reduce)', '(prefers-reduced-motion: reduce)'].map((q) => window.matchMedia?.(q));
    for (const mq of queries) mq?.addEventListener?.('change', apply);
    return () => { for (const mq of queries) mq?.removeEventListener?.('change', apply); };
  }, [settings.lang, settings.theme, settings.accent, settings.bubbleStyle]);
}

/** Startup + background jobs: recurring catch-up, automatic backups, sync when online. */
function useBackgroundJobs(active: boolean) {
  const { t, toast, digits } = useApp();
  const started = useRef(false);
  useEffect(() => {
    if (!active || started.current) return;
    started.current = true;
    const syncIfOn = async () => {
      try {
        const s = await getSyncSettings(db);
        if (s.enabled && s.auto && s.code && navigator.onLine) await syncNow(db);
      } catch (e) { if (!(e instanceof AppError)) console.error(e); }
    };
    const tick = async (first = false) => {
      try {
        const r = await processRecurring(db);
        if (r.posted > 0) toast(t('posted_n', { n: digits(r.posted) }));
        if (first && r.blocked > 0) toast(t('insufficient_rec'), 'bad');
      } catch (e) { console.error(e); }
      try { await maybeAutoBackup(db); } catch (e) { console.error(e); }
      try {
        const s = await getSyncSettings(db);
        if (s.enabled && s.auto && s.code && navigator.onLine) await syncNow(db);
      } catch (e) { if (!(e instanceof AppError)) console.error(e); }
    };
    tick(true);
    const id = window.setInterval(() => tick(), 5 * 60_000);
    const visible = () => { if (!document.hidden) void syncIfOn(); };
    document.addEventListener('visibilitychange', visible);
    const online = () => tick();
    window.addEventListener('online', online);
    // push local changes a few seconds after they happen (when sync is enabled and we are online)
    let timer = 0;
    let last = -1;
    const sub = liveQuery(() => db.outbox.count()).subscribe((n) => {
      if (n === last) return;
      last = n;
      if (n === 0) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        try {
          const s = await getSyncSettings(db);
          if (s.enabled && s.auto && s.code && navigator.onLine) await syncNow(db);
        } catch (e) { if (!(e instanceof AppError)) console.error(e); }
      }, 5000);
    });
    return () => { window.clearInterval(id); window.clearTimeout(timer); sub.unsubscribe(); window.removeEventListener('online', online); document.removeEventListener('visibilitychange', visible); };
  }, [active, t, toast, digits]);
}

/** Optional once-a-day check for a new release (Android/Windows only, off by default, GitHub API only). */
function useDailyUpdateCheck(active: boolean, onNewer: (v: string) => void) {
  const { settings } = useApp();
  const enabled = settings.updateCheckDaily;
  const last = settings.lastUpdateCheck;
  const lang = settings.lang;
  useEffect(() => {
    if (!active || currentPlatform() === 'web') return;
    const run = async () => {
      if (!dailyCheckDue(enabled, last) || !navigator.onLine) return;
      await updateSettings(db, { lastUpdateCheck: Date.now() });
      try {
        const r = await checkForUpdate(APP_VERSION, lang);
        if (r.newer) onNewer(r.latest);
      } catch { /* offline or GitHub unreachable: try again tomorrow */ }
    };
    const id = window.setTimeout(run, 8000);
    return () => window.clearTimeout(id);
  }, [active, enabled, last, lang, onNewer]);
}

function Root() {
  const app = useApp();
  const { ready, currency, settings, txnForm, t } = app;
  const [unlocked, setUnlocked] = useState(false);
  const [update, setUpdate] = useState<null | (() => void)>(null);
  const [storage, setStorage] = useState<string>('');
  const [newVersion, setNewVersion] = useState('');
  useDocumentSettings();
  useEffect(() => { requestPersistence().then(setStorage); }, []);
  useEffect(() => { initPwa((reload) => setUpdate(() => reload)); void initNativeBack(); }, []);
  const locked = settings.lockEnabled && !unlocked;
  useBackgroundJobs(ready && !!currency && settings.onboarded && !locked);
  useDailyUpdateCheck(ready && !!currency && settings.onboarded && !locked, setNewVersion);
  useEffect(() => {
    if (!settings.lockEnabled || !settings.lockOnHide) return;
    let hiddenAt = 0;
    const on = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 30_000) setUnlocked(false);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [settings.lockEnabled, settings.lockOnHide]);

  if (storage === 'unavailable') {
    return (
      <div className="center-screen">
        <div className="card" style={{ maxWidth: 460 }}>
          <h1 className="text-[20px] font-extrabold">{t('app')}</h1>
          <p className="exp leading-7">{t('storage_unavailable')}</p>
          <p className="muted leading-7">{settings.lang === 'fa' ? 'حالت ناشناس (Private) یا تنظیمات مرورگر جلوی ذخیره‌سازی را گرفته است. مرورگر را در حالت عادی باز کنید.' : 'Private browsing or browser settings are blocking storage. Open the app in a normal window.'}</p>
        </div>
      </div>
    );
  }
  if (!ready) return null;
  if (locked) return <><Lock onUnlock={() => setUnlocked(true)} /><Hosts /></>;
  if (!currency || !settings.onboarded) return <><Setup /><Hosts /></>;
  return (
    <>
      <Shell>
        <Suspense fallback={<div className="muted p-6">…</div>}>
          <Page />
        </Suspense>
      </Shell>
      {txnForm && <TxnForm key={JSON.stringify(txnForm).length + (txnForm.edit?.id ?? txnForm.duplicate?.id ?? 'new')} />}
      {update && (
        <div className="toast no-print" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {t('update_ready')}
          <button type="button" className="btn btn-sm btn-primary" onClick={update}>{t('reload')}</button>
        </div>
      )}
      {newVersion && !update && (
        <div className="toast no-print" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {t('update_new_banner', { v: app.digits(newVersion) })}
          <button type="button" className="btn btn-sm btn-primary" onClick={() => { setNewVersion(''); app.navigate('about'); }}>{t('update_view')}</button>
          <button type="button" className="btn btn-sm" onClick={() => setNewVersion('')} aria-label={t('cancel')}>✕</button>
        </div>
      )}
      <Hosts />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Root />
    </AppProvider>
  );
}
