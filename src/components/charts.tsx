// Hand-drawn SVG charts (no chart library). Drawn LTR even inside RTL pages, sized to their container.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../hooks/app';

function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 4 ? 4 : n <= 5 ? 5 : 10;
  return step * p;
}

export interface LineSeries {
  key: string;
  color: string;
  values: number[];
}

export function LineChart({ labels, series, height = 230, ariaLabel }: { labels: string[]; series: LineSeries[]; height?: number; ariaLabel?: string }) {
  const { compact } = useApp();
  const [ref, W] = useWidth<HTMLDivElement>();
  const n = labels.length;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const minV = Math.min(0, ...series.flatMap((s) => s.values));
  const min = minV < 0 ? -niceMax(-minV) : 0;
  const L = 48, R = 16, T = 14, B = 30;
  const H = height;
  const x = (i: number) => (n > 1 ? L + (i * (W - L - R)) / (n - 1) : (W + L - R) / 2);
  const y = (v: number) => T + (H - T - B) * (1 - (v - min) / (max - min));
  return (
    <div ref={ref} style={{ width: '100%', direction: 'ltr' }}>
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={{ display: 'block' }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`lg-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={s.color} stopOpacity={0.22} />
                <stop offset="1" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {[0, 1, 2, 3, 4].map((i) => {
            const v = max - ((max - min) * i) / 4;
            const yy = y(v);
            return (
              <g key={i}>
                <line x1={L} x2={W - R} y1={yy} y2={yy} stroke="var(--line)" strokeDasharray={i === 4 ? undefined : '3 4'} />
                <text x={L - 10} y={yy + 4} textAnchor="end" fill="var(--mu)" fontSize={12}>
                  {compact(Math.round(v))}
                </text>
              </g>
            );
          })}
          {labels.map((lb, i) => (
            <g key={i}>
              <text x={x(i)} y={H - 8} textAnchor="middle" fill="var(--mu)" fontSize={12.5}>
                {lb}
              </text>
            </g>
          ))}
          {series.map((s) => {
            const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
            return (
              <g key={s.key}>
                {n > 1 && <polygon points={`${x(0)},${y(Math.max(0, min))} ${pts} ${x(n - 1)},${y(Math.max(0, min))}`} fill={`url(#lg-${s.key})`} />}
                <polyline points={pts} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
                {n > 0 && <circle cx={x(n - 1)} cy={y(s.values[n - 1])} r={4} fill={s.color} stroke="var(--card)" strokeWidth={2} />}
              </g>
            );
          })}
        </svg>
      )}
      {W === 0 && <div style={{ height: H }} />}
    </div>
  );
}

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export function Donut({ slices, center, sub, size = 180 }: { slices: Slice[]; center: string; sub: string; size?: number }) {
  const { digits, lang } = useApp();
  const total = slices.reduce((s, x) => s + x.value, 0);
  const R = 58;
  const C = 2 * Math.PI * R;
  let off = 0;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 160 160" style={{ width: size, height: size }} role="img" aria-label={`${center} ${sub}`}>
        <circle cx="80" cy="80" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="18" />
        {total > 0 &&
          slices.map((s, i) => {
            const len = (s.value / total) * C;
            const el = (
              <circle key={i} cx="80" cy="80" r={R} fill="none" stroke={s.color} strokeWidth="18" strokeDasharray={`${Math.max(len - 2.4, 0.1)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 80 80)" />
            );
            off += len;
            return el;
          })}
        <text x="80" y="80" textAnchor="middle" fill="var(--tx)" fontSize="19" fontWeight="700" style={{ direction: 'ltr' }}>
          {center}
        </text>
        <text x="80" y="100" textAnchor="middle" fill="var(--mu)" fontSize="12">
          {sub}
        </text>
      </svg>
      <div className="legend">
        {slices.map((s, i) => (
          <div key={i}>
            <i style={{ background: s.color }} />
            <span className="truncate">{s.label}</span>
            <span className="p">{digits(total ? Math.round((s.value / total) * 100) : 0)}{lang === 'fa' ? '٪' : '%'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Grouped vertical bars (income vs expense). */
export function BarChart({ labels, a, b, colorA = 'var(--inc)', colorB = 'var(--mu)', height = 200 }: { labels: string[]; a: number[]; b: number[]; colorA?: string; colorB?: string; height?: number }) {
  const { compact } = useApp();
  const [ref, W] = useWidth<HTMLDivElement>();
  const max = niceMax(Math.max(1, ...a, ...b));
  const L = 46, R = 8, T = 10, B = 28;
  const H = height;
  const n = Math.max(1, labels.length);
  const slot = (W - L - R) / n;
  const bw = Math.max(2, Math.min(18, slot * 0.32));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const every = Math.ceil(n / Math.max(1, Math.floor((W - L) / 54)));
  return (
    <div ref={ref} style={{ width: '100%', direction: 'ltr' }}>
      {W > 0 ? (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
          {[0, 1, 2, 3, 4].map((i) => {
            const v = (max * (4 - i)) / 4;
            return (
              <g key={i}>
                <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" />
                <text x={L - 8} y={y(v) + 4} textAnchor="end" fill="var(--mu)" fontSize={11.5}>{compact(Math.round(v))}</text>
              </g>
            );
          })}
          {labels.map((lb, i) => {
            const cx = L + slot * i + slot / 2;
            return (
              <g key={i}>
                <rect x={cx - bw - 1} y={y(a[i])} width={bw} height={Math.max(0, H - B - y(a[i]))} rx={3} fill={colorA} />
                <rect x={cx + 1} y={y(b[i])} width={bw} height={Math.max(0, H - B - y(b[i]))} rx={3} fill={colorB} />
                {i % every === 0 && <text x={cx} y={H - 9} textAnchor="middle" fill="var(--mu)" fontSize={11.5}>{lb}</text>}
              </g>
            );
          })}
        </svg>
      ) : (
        <div style={{ height: H }} />
      )}
    </div>
  );
}

/** Horizontal bars list, e.g. spending by category. */
export function HBars({ items, empty }: { items: Array<{ label: ReactNode; value: number; color: string; right?: ReactNode }>; empty?: ReactNode }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <>{empty}</>;
  return (
    <div className="flex flex-col gap-3">
      {items.map((it, i) => (
        <div key={i}>
          <div className="flex items-center gap-2 text-[13.5px] mb-1">
            <span className="flex-1 min-w-0 truncate">{it.label}</span>
            <span className="muted whitespace-nowrap">{it.right}</span>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.round((it.value / max) * 100)}%`, background: it.color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Small area sparkline (one fill path + one stroke path), stretched to its box. Drawn LTR: time runs left → right. */
export function Sparkline({ values, className = 'spark', color = 'var(--ac)' }: { values: number[]; className?: string; color?: string }) {
  if (values.length < 2) return null;
  const W = 360, H = 80, pad = 8;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i * W) / (values.length - 1), pad + (H - pad * 2) * (1 - (v - min) / span)] as const);
  // smooth with a simple cardinal curve so few points still read as a trend
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx.toFixed(1)} ${y0.toFixed(1)} ${cx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" style={{ direction: 'ltr' }}>
      <defs>
        <linearGradient id="spark-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="var(--spark-a)" style={{ stopOpacity: 'var(--spark-a)' }} />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} V${H} H0Z`} fill="url(#spark-g)" />
      <path d={d} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  );
}

/** Progress ring (two circles + stroke-dasharray). ratio may exceed 1 (over budget): the ring is then full. */
export function Ring({ ratio, color, size = 60, stroke = 5, children }: { ratio: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, ratio));
  return (
    <span className="r" style={{ width: size, height: size }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.max(0, ratio) * 100)}>
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: size, height: size }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-2)" strokeWidth={stroke} />
        {p > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * p).toFixed(1)} ${c.toFixed(1)}`} />}
      </svg>
      {children && <span className="i">{children}</span>}
    </span>
  );
}
