import { useState } from 'react';
import { Delete, Lock as LockIcon } from 'lucide-react';
import { useApp } from '../hooks/app';
import { verifySecret } from '../lib/crypto';
import { normalizeDigits } from '../lib/money';

export default function Lock({ onUnlock }: { onUnlock: () => void }) {
  const { t, settings, digits } = useApp();
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pin = settings.lockKind === 'pin';
  const tryUnlock = async (val: string) => {
    setBusy(true);
    const ok = await verifySecret(normalizeDigits(val), settings.lockSalt, settings.lockHash);
    setBusy(false);
    if (ok) onUnlock();
    else { setErr(t('wrong_secret')); setV(''); }
  };
  const press = (d: string) => {
    if (busy) return;
    const nv = (v + d).slice(0, 8);
    setV(nv);
    setErr('');
  };
  return (
    <div className="center-screen chrome">
      <div className="text-center" style={{ width: 320, maxWidth: '100%' }}>
        <LockIcon size={40} className="mx-auto text-[var(--ac)]" />
        <h1 className="text-[20px] font-extrabold mt-3">{t('locked_title')}</h1>
        {pin ? (
          <>
            <div className="pin-dots" aria-hidden="true">{Array.from({ length: Math.max(4, v.length) }, (_, i) => <i key={i} className={i < v.length ? 'f' : ''} />)}</div>
            <div className="keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button type="button" key={d} onClick={() => press(d)}>{digits(d)}</button>)}
              <button type="button" aria-label="delete" onClick={() => setV(v.slice(0, -1))}><Delete className="mx-auto" /></button>
              <button type="button" onClick={() => press('0')}>{digits('0')}</button>
              <button type="button" className="!text-[15px]" disabled={v.length < 4 || busy} onClick={() => tryUnlock(v)}>{t('ok')}</button>
            </div>
          </>
        ) : (
          <form className="mt-5" onSubmit={(e) => { e.preventDefault(); tryUnlock(v); }}>
            <input className="input" type="password" autoFocus dir="ltr" value={v} onChange={(e) => { setV(e.target.value); setErr(''); }} aria-label={t('password')} />
            <button type="submit" className="btn btn-primary w-full mt-3" disabled={busy}>{t('unlock')}</button>
          </form>
        )}
        <p className="err mt-3">{err}</p>
      </div>
    </div>
  );
}
