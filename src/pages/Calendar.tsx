import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, HandCoins, Plus, Repeat } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Empty, Money, PageHeader, Segmented } from '../components/ui';
import { TxnRow } from '../components/TxnRow';
import { TxnDetails } from '../components/TxnForm';
import { addDays, addMonthsStart, monthName, monthRange, parts, weekday, weekdayName, weekRange } from '../lib/dates';
import { projectDates } from '../lib/recurring';
import { formatDateFull } from '../lib/format';
import { paidMap } from '../lib/debts';
import type { Debt, Recurring, Txn } from '../lib/types';

type View = 'day' | 'week' | 'month';

export default function Calendar() {
  const { t, data, today, cal, weekStart, lang, digits, compact, nf, openTxnForm, catById, catName, navigate } = useApp();
  const [view, setView] = useState<View>('month');
  const [anchor, setAnchor] = useState(today);
  const [sel, setSel] = useState(today);
  const [open, setOpen] = useState<Txn | null>(null);

  const [rs, re] = view === 'month' ? monthRange(anchor, cal) : view === 'week' ? weekRange(anchor, weekStart) : [anchor, anchor];
  const gridStart = view === 'month' ? weekRange(rs, weekStart)[0] : rs;
  const gridEnd = view === 'month' ? weekRange(re, weekStart)[1] : re;

  const paid = useMemo(() => paidMap(data.debtPayments), [data.debtPayments]);
  // due dates of open debts & receivables
  const dues = useMemo(() => {
    const m = new Map<string, Debt[]>();
    for (const d of data.debts) {
      if (!d.dueDate || d.dueDate < gridStart || d.dueDate > gridEnd || d.amount - (paid.get(d.id) ?? 0) <= 0) continue;
      const a = m.get(d.dueDate);
      if (a) a.push(d); else m.set(d.dueDate, [d]);
    }
    return m;
  }, [data.debts, paid, gridStart, gridEnd]);

  const { byDay, sched } = useMemo(() => {
    const byDay = new Map<string, Txn[]>();
    for (const x of data.txns) {
      if (x.date < gridStart || x.date > gridEnd) continue;
      const a = byDay.get(x.date);
      if (a) a.push(x); else byDay.set(x.date, [x]);
    }
    const sched = new Map<string, Recurring[]>();
    for (const r of data.recurring) {
      for (const d of projectDates(r, gridStart, gridEnd)) {
        const a = sched.get(d);
        if (a) a.push(r); else sched.set(d, [r]);
      }
    }
    return { byDay, sched };
  }, [data.txns, data.recurring, gridStart, gridEnd]);

  const step = (dir: number) => {
    const next = view === 'month' ? addMonthsStart(anchor, dir, cal) : addDays(anchor, view === 'week' ? 7 * dir : dir);
    setAnchor(next);
    setSel(view === 'day' ? next : sel);
  };
  const title = (() => {
    if (view === 'month') { const p = parts(anchor, cal); return `${monthName(p.m, lang)} ${digits(p.y)}`; }
    if (view === 'week') return `${formatDateFull(rs, nf).split(/[،,] /)[1]} – ${formatDateFull(re, nf).split(/[،,] /)[1]}`;
    return formatDateFull(anchor, nf);
  })();
  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  const Prev = lang === 'fa' ? ChevronRight : ChevronLeft;
  const Next = lang === 'fa' ? ChevronLeft : ChevronRight;

  const dayList = (d: string) => {
    const tx = byDay.get(d) ?? [];
    const sc = sched.get(d) ?? [];
    const du = dues.get(d) ?? [];
    return (
      <>
        {du.map((x) => (
          <button type="button" key={'debt' + x.id} className="row" style={{ borderStyle: 'dashed' }} onClick={() => navigate('debts', { id: x.id })}>
            <span className="ic" style={{ background: 'var(--s-info)', color: 'var(--info)' }}><HandCoins size={18} /></span>
            <span className="main">
              <b>{x.person}{x.description ? ` · ${x.description}` : ''}</b>
              <small>{d < today ? t('overdue') : t('debt_due')} · {t(x.kind === 'owe' ? 'debt_owe' : 'debt_owed')}</small>
            </span>
            <Money value={x.amount - (paid.get(x.id) ?? 0)} className={`amt ${x.kind === 'owe' ? 'exp' : 'inc'}`} />
          </button>
        ))}
        {sc.map((r) => (
          <div key={r.id + d} className="row" style={{ borderStyle: 'dashed' }}>
            <span className="ic" style={{ background: 'var(--tint)', color: 'var(--ac)' }}><Repeat size={18} /></span>
            <span className="main">
              <b>{r.description || (r.type === 'transfer' ? t('transfer') : catName(catById.get(r.categoryId)))}</b>
              <small>{d < today ? t('overdue') : t('scheduled')} · {r.type === 'expense' ? t('bills_upcoming') : t(r.type)}</small>
            </span>
            <Money value={r.amount} sign={r.type === 'income' ? '+' : r.type === 'expense' ? '-' : ''} className="amt muted" />
          </div>
        ))}
        {tx.map((x) => <TxnRow key={x.id} x={x} onOpen={setOpen} />)}
        {!tx.length && !sc.length && !du.length && <Empty>{t('no_activity')}</Empty>}
      </>
    );
  };

  const wdOrder = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
  return (
    <>
      <PageHeader title={t('nav_calendar')}>
        <Segmented<View> small value={view} onChange={(v) => { setView(v); setAnchor(sel); }} options={[{ value: 'day', label: t('view_day') }, { value: 'week', label: t('view_week') }, { value: 'month', label: t('view_month') }]} />
      </PageHeader>
      <Card className="mb-4">
        <div className="flex items-center gap-2 mb-3 chrome">
          <button type="button" className="btn btn-icon" aria-label={t('prev')} onClick={() => step(-1)}><Prev size={20} /></button>
          <b className="flex-1 text-center text-[16px]">{title}</b>
          <button type="button" className="btn btn-icon" aria-label={t('next')} onClick={() => step(1)}><Next size={20} /></button>
          <button type="button" className="btn btn-sm" onClick={() => { setAnchor(today); setSel(today); }}>{t('today')}</button>
        </div>
        {view === 'month' && (
          <div className="cal chrome">
            {wdOrder.map((w) => <div key={w} className="wd">{weekdayName(w, lang, true)}</div>)}
            {days.map((d) => {
              const tx = byDay.get(d) ?? [];
              const inc = tx.filter((x) => x.type === 'income').reduce((s, x) => s + x.amount, 0);
              const exp = tx.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amount, 0);
              const hasTr = tx.some((x) => x.type === 'transfer');
              const sc = (sched.get(d) ?? []).length > 0;
              const hasDue = (dues.get(d) ?? []).length > 0;
              const out = d < rs || d > re;
              return (
                <button type="button" key={d} className={`d ${out ? 'out' : ''} ${d === today ? 'today' : ''} ${d === sel ? 'sel' : ''}`} onClick={() => setSel(d)} aria-label={formatDateFull(d, nf)}>
                  <span className="n">{digits(parts(d, cal).d)}</span>
                  {exp > 0 && <span className="s muted desk-only">-{compact(exp)}</span>}
                  {inc > 0 && <span className="s inc desk-only">+{compact(inc)}</span>}
                  <span className="dots">
                    {inc > 0 && <i style={{ background: 'var(--inc)' }} />}
                    {exp > 0 && <i style={{ background: 'var(--mu)' }} />}
                    {hasTr && <i style={{ background: 'var(--trf)' }} />}
                    {sc && <i style={{ background: 'var(--warn)' }} />}
                    {hasDue && <i style={{ background: 'var(--info)' }} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {view === 'month' && (
          <div className="chart-legend mt-3 !mb-0">
            <span><i style={{ background: 'var(--inc)' }} />{t('income')}</span>
            <span><i style={{ background: 'var(--mu)' }} />{t('expense')}</span>
            <span><i style={{ background: 'var(--trf)' }} />{t('transfer')}</span>
            <span><i style={{ background: 'var(--warn)' }} />{t('scheduled')}</span>
            {data.debts.length > 0 && <span><i style={{ background: 'var(--info)' }} />{t('debt_due')}</span>}
          </div>
        )}
        {view === 'week' && days.map((d) => (
          <div key={d} className="mb-3">
            <div className={`text-[13.5px] font-bold mb-1 ${d === today ? 'text-[var(--ac)]' : ''}`}>{weekdayName(weekday(d), lang)} · {formatDateFull(d, nf).split(/[،,] /)[1]}</div>
            {dayList(d)}
          </div>
        ))}
        {view === 'day' && dayList(anchor)}
      </Card>
      {view === 'month' && (
        <Card>
          <CardHeader title={formatDateFull(sel, nf)}>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => openTxnForm({ date: sel })}><Plus size={15} />{t('add')}</button>
          </CardHeader>
          {dayList(sel)}
        </Card>
      )}
      {open && <TxnDetails x={open} onClose={() => setOpen(null)} />}
    </>
  );
}
