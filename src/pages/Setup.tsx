import { useState } from 'react';
import { useApp } from '../hooks/app';
import { Field, Segmented } from '../components/ui';
import { Logo } from '../components/Shell';
import { db } from '../db/db';
import { completeSetup, updateSettings } from '../db/repo';
import { seedDemo } from '../services/demo';
import type { Currency, Lang } from '../lib/types';

export default function Setup() {
  const { t, settings, errorToast } = useApp();
  const [currency, setCurrency] = useState<Currency | ''>('');
  const [name, setName] = useState('');
  const [acc, setAcc] = useState('');
  const [busy, setBusy] = useState(false);
  const setLang = (l: Lang) => updateSettings(db, { lang: l });
  const start = async (demo: boolean) => {
    if (!currency) return;
    setBusy(true);
    try {
      await completeSetup(db, { lang: settings.lang, currency, userName: name, firstAccountName: demo ? '' : acc });
      if (demo) {
        await seedDemo(db, settings.lang);
        const first = await db.accounts.toCollection().first();
        if (first) await updateSettings(db, { defaultAccountId: first.id });
      }
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="center-screen">
      <div className="card w-full" style={{ maxWidth: 460 }}>
        <div className="flex justify-center"><Logo /></div>
        <h1 className="text-[22px] font-extrabold text-center mb-4">{t('welcome')}</h1>
        <Field label={t('setup_lang')}>
          <Segmented value={settings.lang} onChange={setLang} options={[{ value: 'fa', label: 'فارسی' }, { value: 'en', label: 'English' }]} />
        </Field>
        <Field label={t('setup_currency')} hint={t('setup_currency_hint')}>
          <Segmented value={currency} onChange={(v) => setCurrency(v as Currency)} options={[{ value: 'toman', label: t('toman') }, { value: 'rial', label: t('rial') }]} />
        </Field>
        <Field label={t('setup_name')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Field label={`${t('setup_account')} (${t('optional')})`}>
          <input className="input" value={acc} onChange={(e) => setAcc(e.target.value)} placeholder={t('setup_account_ph')} maxLength={120} />
        </Field>
        <button type="button" className="btn btn-primary w-full mt-2" disabled={!currency || busy} onClick={() => start(false)}>{t('start')}</button>
        <button type="button" className="btn w-full mt-2" disabled={!currency || busy} onClick={() => start(true)} id="demo-btn">{t('demo_data')}</button>
      </div>
    </div>
  );
}
