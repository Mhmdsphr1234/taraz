import { useEffect, useState } from 'react';
import { Download, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, PageHeader, ToggleRow } from '../components/ui';
import { Logo } from '../components/Shell';
import { APP_VERSION, updateSettings } from '../db/repo';
import { db } from '../db/db';
import { checkForUpdate, checkWebUpdate, currentPlatform, downloadUrls, isPortable, type UpdateInfo } from '../services/updates';
import { installPrompt, onInstallChange } from '../services/pwa';
import { isNativeApp } from '../services/native';

export default function About() {
  const { t, digits, lang } = useApp();
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  const standalone = isNativeApp() || window.matchMedia?.('(display-mode: standalone)').matches;
  return (
    <>
      <PageHeader title={t('nav_about')} />
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card>
          <Logo />
          <p className="leading-7">{t('about_text')}</p>
          <p className="muted">{t('version')} {digits(APP_VERSION)}</p>
        </Card>
        <UpdateCard />
        <Card>
          <CardHeader icon={<ShieldCheck size={19} />} title={t('about_privacy')} />
          <p className="leading-7">{t('about_privacy_text')}</p>
        </Card>
        <Card>
          <CardHeader icon={<Download size={19} />} title={t('install_app')} />
          <p className="leading-7">{t('install_hint')}</p>
          {standalone ? (
            <span className="badge good">{t('installed')}</span>
          ) : installPrompt.event ? (
            <button type="button" className="btn btn-primary" onClick={() => installPrompt.prompt()}>{t('install_app')}</button>
          ) : (
            <p className="muted text-[13px] leading-6">
              {lang === 'fa'
                ? 'اندروید (Chrome): منوی ⋮ ← «نصب برنامه» یا «افزودن به صفحه اصلی». ویندوز (Edge/Chrome): آیکون نصب در نوار آدرس یا منو ← «برنامه‌ها» ← «نصب این سایت به‌عنوان برنامه».'
                : 'Android (Chrome): menu ⋮ → "Install app" / "Add to Home screen". Windows (Edge/Chrome): the install icon in the address bar, or menu → Apps → "Install this site as an app".'}
            </p>
          )}
        </Card>
      </div>
    </>
  );
}

function UpdateCard() {
  const { t, digits, settings, lang } = useApp();
  const platform = currentPlatform();
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [msg, setMsg] = useState('');
  const check = async () => {
    setBusy(true);
    setMsg('');
    setInfo(null);
    try {
      if (platform === 'web') {
        await checkWebUpdate();
        setMsg(t('update_hint_web'));
      } else {
        const r = await checkForUpdate(APP_VERSION, lang);
        setInfo(r);
        await updateSettings(db, { lastUpdateCheck: Date.now() });
        if (!r.newer) setMsg(t('up_to_date', { v: digits(APP_VERSION) }));
      }
    } catch {
      setMsg(t('update_check_failed'));
    } finally {
      setBusy(false);
    }
  };
  const links = downloadUrls(platform);
  const portable = isPortable();
  const ordered = portable ? [...links].reverse() : links;
  return (
    <Card>
      <CardHeader icon={<RefreshCw size={19} />} title={t('updates')} />
      <p className="muted">{t('version')} {digits(APP_VERSION)}</p>
      <button type="button" className="btn btn-primary" onClick={check} disabled={busy}>
        <RefreshCw size={17} /> {busy ? t('checking') : t('check_updates')}
      </button>
      {msg && <p className="leading-7 mt-3" role="status">{msg}</p>}
      {info?.newer && (
        <div className="mt-3">
          <b className="block text-[16px] mb-2 inc">{t('update_available', { v: digits(info.latest) })}</b>
          {info.notes && (
            <>
              <small className="muted block mb-1">{t('whats_new')}</small>
              <div className="update-notes selectable" dir="auto">{info.notes}</div>
            </>
          )}
          <div className="flex gap-2 flex-wrap mt-3">
            {ordered.map((l, i) => (
              <a key={l.kind} className={`btn ${i === 0 ? 'btn-primary' : ''}`} href={l.url} target="_blank" rel="noopener noreferrer">
                <Download size={17} /> {t(l.kind === 'apk' ? 'update_download_apk' : l.kind === 'setup' ? 'update_download_setup' : 'update_download_portable')}
              </a>
            ))}
            <a className="btn" href={info.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> GitHub</a>
          </div>
          <p className="muted text-[13px] leading-6 mt-3">{t(platform === 'android' ? 'update_hint_android' : 'update_hint_windows')}</p>
        </div>
      )}
      {platform !== 'web' && (
        <div className="mt-3">
          <ToggleRow label={t('update_daily')} on={settings.updateCheckDaily} onChange={(v) => updateSettings(db, { updateCheckDaily: v })} />
        </div>
      )}
      <p className="muted text-[12.5px] leading-6 mt-2">{t('update_privacy')}</p>
    </Card>
  );
}
