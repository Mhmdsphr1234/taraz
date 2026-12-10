import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight, BarChart3, CreditCard, CalendarDays, CloudUpload, HandCoins, Home, Info, LayoutGrid, Plus, RefreshCw, Repeat, Settings, Tags, Target, CalendarRange
} from 'lucide-react';
import { useApp } from '../hooks/app';
import type { Page } from '../hooks/route';
import type { I18nKey } from '../lib/i18n';
import { Modal, Switch } from './ui';
import { db } from '../db/db';
import { updateSettings, APP_VERSION } from '../db/repo';

export const NAV: Array<{ page: Page; key: I18nKey; icon: typeof Home }> = [
  { page: 'dashboard', key: 'nav_dashboard', icon: Home },
  { page: 'accounts', key: 'nav_accounts', icon: CreditCard },
  { page: 'transactions', key: 'nav_transactions', icon: ArrowLeftRight },
  { page: 'budgets', key: 'nav_budgets', icon: CalendarRange },
  { page: 'goals', key: 'nav_goals', icon: Target },
  { page: 'debts', key: 'nav_debts', icon: HandCoins },
  { page: 'recurring', key: 'nav_recurring', icon: Repeat },
  { page: 'calendar', key: 'nav_calendar', icon: CalendarDays },
  { page: 'reports', key: 'nav_reports', icon: BarChart3 },
  { page: 'categories', key: 'nav_categories', icon: Tags },
  { page: 'settings', key: 'nav_settings', icon: Settings },
  { page: 'backup', key: 'nav_backup', icon: CloudUpload },
  { page: 'sync', key: 'nav_sync', icon: RefreshCw },
  { page: 'about', key: 'nav_about', icon: Info }
];

// bottom tab bar on phones: 4 tabs + «more» (Cards tab added in 1.3.0)
export const MOBILE: Page[] = ['dashboard', 'accounts', 'transactions', 'reports'];

export function isDarkTheme(theme: 'light' | 'dark' | 'system'): boolean {
  return theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

export function Logo() {
  const { t } = useApp();
  return (
    <div className="logo chrome">
      <div className="logo-title">
        <span className="grad-text">{t('app')}</span>
        <svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true">
          <defs>
            <linearGradient id="lgo" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="var(--ac2)" />
              <stop offset="1" stopColor="#8f7dff" />
            </linearGradient>
          </defs>
          <rect x="2" y="17" width="5" height="11" rx="1.5" fill="url(#lgo)" />
          <rect x="10" y="12" width="5" height="16" rx="1.5" fill="url(#lgo)" />
          <rect x="18" y="15" width="5" height="13" rx="1.5" fill="url(#lgo)" />
          <rect x="26" y="8" width="5" height="20" rx="1.5" fill="url(#lgo)" />
          <path d="M3 13 L12 7 L19 10 L31 2" stroke="url(#lgo)" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M26 2 h5 v5" stroke="url(#lgo)" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <small>{t('tagline')}</small>
    </div>
  );
}

function Mountains() {
  return (
    <svg className="mountains" viewBox="0 0 1200 220" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="mt1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a3570" stopOpacity="0.9" />
          <stop offset="1" stopColor="#0a1020" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="mt2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2452" stopOpacity="0.9" />
          <stop offset="1" stopColor="#0a1020" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 150 L90 95 L160 130 L260 60 L340 115 L430 70 L520 125 L600 80 L690 40 L780 105 L860 75 L950 120 L1040 70 L1120 110 L1200 85 L1200 220 L0 220 Z" fill="url(#mt1)" />
      <path d="M0 175 L120 130 L210 160 L320 110 L420 150 L540 115 L650 160 L760 120 L880 155 L990 125 L1100 160 L1200 135 L1200 220 L0 220 Z" fill="url(#mt2)" />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t, route, navigate, settings, openTxnForm, digits } = useApp();
  const mainRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const dark = isDarkTheme(settings.theme);
  // reset scroll only when the page changes (saves/deletes keep the position)
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [route.page]);
  const go = (p: Page) => { setMore(false); navigate(p); };
  return (
    <div className="app-shell">
      <aside className="sidebar chrome" aria-label="navigation">
        <Logo />
        <button type="button" className="btn btn-primary side-add" onClick={() => openTxnForm({})}>
          <Plus size={19} /> {t('new_txn')}
        </button>
        <nav className="nav-scroll">
          {NAV.map((n) => (
            <button type="button" key={n.page} className={`nav-item ${route.page === n.page ? 'on' : ''}`} onClick={() => go(n.page)} aria-current={route.page === n.page ? 'page' : undefined}>
              <n.icon size={22} strokeWidth={1.8} />
              <span>{t(n.key)}</span>
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <div className="dm-row">
            <span>{t('dark_mode')}</span>
            <Switch on={dark} label={t('dark_mode')} onChange={(v) => updateSettings(db, { theme: v ? 'dark' : 'light' })} />
          </div>
          <div className="ver">{t('version')} {digits(APP_VERSION)}</div>
        </div>
      </aside>
      <main className="app-main" ref={mainRef} id="main">
        {route.page === 'dashboard' && dark && <Mountains />}
        <div className="app-inner">{children}</div>
      </main>
      <nav className="bottom-nav chrome" aria-label="navigation">
        {MOBILE.map((p) => {
          const n = NAV.find((x) => x.page === p)!;
          return (
            <button type="button" key={p} className={route.page === p ? 'on' : ''} onClick={() => go(p)} aria-current={route.page === p ? 'page' : undefined}>
              <n.icon size={22} strokeWidth={1.8} />
              <span>{t(n.key)}</span>
            </button>
          );
        })}
        <button type="button" className={!MOBILE.includes(route.page) ? 'on' : ''} onClick={() => setMore(true)}>
          <LayoutGrid size={22} strokeWidth={1.8} />
          <span>{t('nav_more')}</span>
        </button>
      </nav>
      <button type="button" className="fab chrome" aria-label={t('new_txn')} title={t('new_txn')} onClick={() => openTxnForm({})}>
        <Plus size={28} strokeWidth={2.2} />
      </button>
      {more && (
        <Modal title={t('nav_more')} onClose={() => setMore(false)}>
          <div className="grid grid-cols-3 gap-2 pb-2 chrome">
            {NAV.filter((n) => !MOBILE.includes(n.page)).map((n) => (
              <button type="button" key={n.page} onClick={() => go(n.page)} className={`card !p-3 flex flex-col items-center gap-2 text-[13px] min-h-[84px] justify-center ${route.page === n.page ? '!border-[var(--ac)]' : ''}`}>
                <n.icon size={24} strokeWidth={1.8} className="text-[var(--ac)]" />
                <span className="text-center leading-tight">{t(n.key)}</span>
              </button>
            ))}
          </div>
          <div className="dm-row my-2">
            <span>{t('dark_mode')}</span>
            <Switch on={dark} label={t('dark_mode')} onChange={(v) => updateSettings(db, { theme: v ? 'dark' : 'light' })} />
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Hosts() {
  const { confirmState, toastState, t } = useApp();
  return (
    <>
      {confirmState && (
        <Modal
          title={confirmState.title ?? t('are_you_sure')}
          onClose={() => confirmState.resolve(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => confirmState.resolve(false)}>{t('cancel')}</button>
              <button type="button" className={`btn ${confirmState.danger ? 'btn-primary' : 'btn-primary'}`} style={confirmState.danger ? { background: 'var(--exp)', boxShadow: 'none', color: '#fff' } : undefined} onClick={() => confirmState.resolve(true)} autoFocus>
                {confirmState.confirmLabel ?? t('confirm')}
              </button>
            </>
          }
        >
          <p className="my-2 leading-7">{confirmState.message}</p>
        </Modal>
      )}
      {toastState && (
        <div key={toastState.id} className={`toast ${toastState.kind === 'bad' ? 'bad' : ''}`} role="status" aria-live="polite">
          {toastState.msg}
        </div>
      )}
    </>
  );
}

