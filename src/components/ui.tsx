import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../hooks/app';

export function Card({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`card ${className}`} id={id}>
      {children}
    </section>
  );
}

export function CardHeader({ icon, title, children }: { icon?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <h3 className="card-h">
      {icon && <span className="hi">{icon}</span>}
      <span>{title}</span>
      {children && <span className="push flex items-center gap-2 flex-wrap">{children}</span>}
    </h3>
  );
}

export function PageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-h">
      <h1>{title}</h1>
      {children && <div className="push">{children}</div>}
    </header>
  );
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted block mt-1 text-[12px]">{hint}</small>}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, small, label, scroll }: { value: T; options: Array<{ value: T; label: ReactNode }>; onChange: (v: T) => void; small?: boolean; label?: string; scroll?: boolean }) {
  return (
    <div className={`seg chrome ${small ? 'sm' : ''} ${scroll ? 'scroll' : ''}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" dir="ltr" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

export function ToggleRow({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="flex-1">
        <div className="text-[14.5px]">{label}</div>
        {hint && <div className="muted text-[12.5px]">{hint}</div>}
      </div>
      <Switch on={on} onChange={onChange} label={label} />
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" style={wide ? { maxWidth: 760 } : undefined}>
        <div className="grabber" />
        <div className="sheet-h chrome">
          <h2>{title}</h2>
          <button type="button" className="btn btn-icon bub" onClick={onClose} aria-label={t('close')}>
            <X size={20} />
          </button>
        </div>
        <div className="sheet-b">{children}</div>
        {footer && <div className="sheet-f chrome">{footer}</div>}
      </div>
    </div>
  );
}

/** Amount with unit; sign + number isolated LTR so the minus sits next to the digits in RTL. */
export function Money({ value, sign, className = '', unit = true }: { value: number; sign?: '+' | '-' | ''; className?: string; unit?: boolean }) {
  const { num, unit: u } = useApp();
  const neg = value < 0;
  const s = sign ?? (neg ? '-' : '');
  return (
    <span className={className}>
      <bdi dir="ltr">
        {s}
        {num(Math.abs(value))}
      </bdi>
      {unit && <small> {u}</small>}
    </span>
  );
}

export function ProgressBar({ ratio, color }: { ratio: number; color?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  return (
    <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%`, ...(color ? { background: color } : {}) }} />
    </div>
  );
}

export function Empty({ children }: { children?: ReactNode }) {
  const { t } = useApp();
  return <p className="muted text-center py-6">{children ?? t('empty')}</p>;
}
