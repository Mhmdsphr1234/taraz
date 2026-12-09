import { useEffect, useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, PageHeader } from '../components/ui';
import { Logo } from '../components/Shell';
import { APP_VERSION } from '../db/repo';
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
