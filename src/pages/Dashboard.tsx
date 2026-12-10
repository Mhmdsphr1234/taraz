import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BarChart3, CalendarDays, ChevronLeft, ChevronRight, History, Moon, PieChart, Search, Settings as SettingsIcon, Sun, Target, Wallet, Bell, TriangleAlert, HandCoins } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Empty, Money, ProgressBar, Segmented } from '../components/ui';
import { Donut, LineChart } from '../components/charts';
import { TxnRow } from '../components/TxnRow';
import { TxnDetails } from '../components/TxnForm';
import { isDarkTheme } from '../components/Shell';
import { monthRange, addDays, parts } from '../lib/dates';
import { periodTotals, totalBalance } from '../lib/ledger';
import { monthOverMonth, series, type ChartMode } from '../lib/reports';
import { budgetStatus } from '../lib/budget';
import { formatDateFull } from '../lib/format';
import { DONUT_PALETTE } from '../lib/defaults';
import { goalSaved, postRecurringNow, updateSettings } from '../db/repo';
import { db } from '../db/db';
import { monthName } from '../lib/dates';
import { DEBT_REMIND_DAYS, debtRemaining, debtTotals, sortDebts } from '../lib/debts';
import type { Txn } from '../lib/types';

const FA_GREG = ['ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن', 'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر'];

export function sortTxns(a: Txn, b: Txn) {
  return a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt;
}

function Delta({ v, invert }: { v: number | null; invert?: boolean }) {
  const { digits, t } = useApp();
  if (v === null) return <span className="delta" style={{ opacity: 0.75 }}>—</span>;
  const good = invert ? v <= 0 : v >= 0;
  return (
    <span className={`delta ${good ? 'up' : 'down'}`} title={t('vs_prev')}>
      <bdi dir="ltr">{v >= 0 ? '▲' : '▼'} {v > 0 ? '+' : ''}{digits(v)}%</bdi>
    </span>
  );
}

export default function Dashboard() {
  const app = useApp();
  const { t, lang, data, today, cal, balances, settings, navigate, digits, compact, unit, catName, catById, num, weekStart, toast, errorToast, nf } = app;
  const [mode, setMode] = useState<ChartMode>('m');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Txn | null>(null);

  const m = useMemo(() => {
    const [ms, me] = monthRange(today, cal);
    const tot = periodTotals(data.txns, ms, me);
    const mom = monthOverMonth(data.txns, today, cal);
    const byCat = new Map<string, number>();
    for (const x of data.txns) if (x.type === 'expense' && x.date >= ms && x.date <= me) byCat.set(x.categoryId, (byCat.get(x.categoryId) ?? 0) + x.amount);
    const sorted = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5).map(([id, v], i) => ({ label: catName(catById.get(id)), value: v, color: DONUT_PALETTE[i] }));
    const rest = sorted.slice(5).reduce((s, x) => s + x[1], 0);
    if (rest > 0) top.push({ label: t('other'), value: rest, color: DONUT_PALETTE[5] });
    const recent = [...data.txns].sort(sortTxns).slice(0, 5);
    return { tot, mom, slices: top, recent };
  }, [data.txns, today, cal, catById, catName, t]);

  const chart = useMemo(() => series(data.txns, mode, today, cal), [data.txns, mode, today, cal]);
  const labels = chart.map((p) => {
    if (mode === 'y') return digits(p.key);
    if (mode === 'm') return monthName(Number(p.key.split('-')[1]), lang, true);
    const [y, q2] = p.key.split('-Q');
    return lang === 'fa' ? `${digits(q2)}/${digits(y.slice(2))}` : `Q${q2} ${y.slice(2)}`;
  });

  const active = data.accounts.filter((a) => !a.archived);
  const total = totalBalance(data.accounts, balances);
  const rate = m.tot.income > 0 ? Math.max(0, Math.min(100, Math.round((m.tot.net / m.tot.income) * 100))) : 0;
  const goals = data.goals.map((g) => {
    const saved = goalSaved(data.goalEntries, g.id);
    return { g, saved, ratio: g.target ? saved / g.target : 0 };
  });
  const activeGoals = goals.filter((x) => x.saved < x.g.target);
  const goalRatio = goals.length ? goals.reduce((s, x) => s + Math.min(x.saved, x.g.target), 0) / goals.reduce((s, x) => s + x.g.target, 0) : 0;
  const featured = [...activeGoals].sort((a, b) => b.ratio - a.ratio)[0] ?? goals[0];
  const due = data.recurring.filter((r) => r.enabled && r.nextDate <= today && (!r.endDate || r.nextDate <= r.endDate));
  const upcoming = data.recurring.filter((r) => r.enabled && r.nextDate > today && r.nextDate <= addDays(today, Math.max(r.remindDays, 0)));
  // open debts/receivables that are overdue or due within DEBT_REMIND_DAYS (in-app reminders)
  const soon = addDays(today, DEBT_REMIND_DAYS);
  const debtDue = sortDebts(data.debts.filter((d) => d.dueDate && d.dueDate <= soon && debtRemaining(d, data.debtPayments) > 0), data.debtPayments);
  const debtOverdue = debtDue.filter((d) => d.dueDate < today).length;
  const alerts = data.budgets.map((b) => ({ b, s: budgetStatus(b, data.txns, today, { cal, weekStart }) })).filter((x) => x.s.state === 'near' || x.s.state === 'over');
  const dark = isDarkTheme(settings.theme);
  const gp = parts(today, 'gregorian');
  const name = settings.userName.trim();

  const post = async (id: string, doPost: boolean) => {
    try {
      await postRecurringNow(db, id, doPost);
      toast(t('saved'));
    } catch (e) {
      errorToast(e);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 mb-3 flex-wrap relative">
        <label className="search" style={{ flex: '1 1 320px', maxWidth: 640 }}>
          <Search size={19} className="muted flex-none" />
          <input
            type="search"
            placeholder={t('search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && navigate('transactions', q.trim() ? { q: q.trim() } : {})}
            aria-label={t('search')}
          />
        </label>
        <div className="desk-only items-center gap-2 chrome" style={{ marginInlineStart: 'auto' }}>
          <button type="button" className="btn btn-icon" aria-label={t('dark_mode')} title={t('dark_mode')} onClick={() => updateSettings(db, { theme: dark ? 'light' : 'dark' })}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <button type="button" className="btn btn-icon relative" aria-label={t('nav_calendar')} title={t('nav_calendar')} onClick={() => navigate('calendar')}>
            <Bell size={19} />
            {due.length + alerts.length + debtOverdue > 0 && <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full" style={{ background: 'var(--exp)' }} />}
          </button>
          <button type="button" className="btn btn-icon" aria-label={t('nav_settings')} title={t('nav_settings')} onClick={() => navigate('settings')}>
            <SettingsIcon size={19} />
          </button>
        </div>
      </div>

      <div className="topbar">
        <div className="greet">
          <h1>
            <span className="grad-text">{t('hello')}{name ? ` ${name}` : ''}</span>
            {name ? t('hello_suffix') : ''}! <span aria-hidden="true">👋</span>
          </h1>
          <p>{t('greeting_sub')} <span aria-hidden="true">😊</span></p>
        </div>
        <div className="datecard chrome">
          <CalendarDays size={34} strokeWidth={1.6} className="text-[var(--ac)] flex-none" />
          <div>
            <b>{formatDateFull(today, nf)}</b>
            <small>{lang === 'fa' ? `${digits(gp.d)} ${FA_GREG[gp.m - 1]} ${digits(gp.y)}` : (() => { const j = parts(today, 'jalali'); return `${j.d} ${['Farvardin','Ordibehesht','Khordad','Tir','Mordad','Shahrivar','Mehr','Aban','Azar','Dey','Bahman','Esfand'][j.m - 1]} ${j.y}`; })()}</small>
          </div>
        </div>
      </div>

      <div className="stats">
        <button type="button" className="stat g-in" onClick={() => navigate('reports')}>
          <div className="min-w-0">
            <span className="lbl">{t('stat_income')}</span>
            <span className={`amt ${num(m.tot.income).length > 11 ? 'long' : ''}`}><bdi dir="ltr">{num(m.tot.income)}</bdi><small>{unit}</small></span>
            <Delta v={m.mom.income} />
          </div>
          <span className="ico" aria-hidden="true">👛</span>
        </button>
        <button type="button" className="stat g-ex" onClick={() => navigate('reports')}>
          <div className="min-w-0">
            <span className="lbl">{t('stat_expense')}</span>
            <span className={`amt ${num(m.tot.expense).length > 11 ? 'long' : ''}`}><bdi dir="ltr">{num(m.tot.expense)}</bdi><small>{unit}</small></span>
            <Delta v={m.mom.expense} invert />
          </div>
          <span className="ico" aria-hidden="true">💳</span>
        </button>
        <button type="button" className="stat g-bal" onClick={() => navigate('accounts')}>
          <div className="min-w-0">
            <span className="lbl">{t('stat_balance')}</span>
            <span className={`amt ${num(total).length > 11 ? 'long' : ''}`}><bdi dir="ltr">{total < 0 ? '-' : ''}{num(Math.abs(total))}</bdi><small>{unit}</small></span>
            <span className="delta" style={{ opacity: 0.85 }}>{digits(active.length)} {t('nav_accounts')}</span>
          </div>
          <span className="ico" aria-hidden="true">🐷</span>
        </button>
        {goals.length > 0 ? (
          <button type="button" className="stat g-net" onClick={() => navigate('goals')}>
            <div className="min-w-0 flex-1">
              <span className="lbl">{t('goals_card')} {lang === 'fa' ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</span>
              <span className="block text-[13px] mt-2 opacity-90">{t('goals_active', { a: digits(activeGoals.length), b: digits(goals.length) })}</span>
              <div className="pb white"><i style={{ width: `${Math.round(goalRatio * 100)}%`, background: 'linear-gradient(90deg,#5b8cff,#3b6cf6)' }} /></div>
            </div>
            <span className="ico" aria-hidden="true">🎯</span>
          </button>
        ) : (
          <div className="stat g-net">
            <div className="min-w-0 flex-1">
              <span className="lbl">{t('stat_net')}</span>
              <span className={`amt ${num(m.tot.net).length > 11 ? 'long' : ''}`}><bdi dir="ltr">{m.tot.net < 0 ? '-' : ''}{num(Math.abs(m.tot.net))}</bdi><small>{unit}</small></span>
              <div className="pb white"><i style={{ width: `${rate}%` }} /></div>
              <span className="text-[12px] opacity-90">{t('savings_rate')}: {digits(rate)}%</span>
            </div>
            <span className="ico" aria-hidden="true">🎯</span>
          </div>
        )}
      </div>

      <div className="grid2">
        <Card>
          <CardHeader icon={<PieChart size={19} />} title={t('exp_categories')} />
          {m.slices.length ? (
            <Donut slices={m.slices} center={compact(m.tot.expense)} sub={unit} />
          ) : (
            <Empty />
          )}
        </Card>
        <Card className="m-first">
          <CardHeader icon={<BarChart3 size={19} />} title={t('overview')}>
            <Segmented<ChartMode>
              small
              value={mode}
              onChange={setMode}
              options={[
                { value: 'm', label: t('monthly') },
                { value: 'q', label: t('quarterly') },
                { value: 'y', label: t('yearly') }
              ]}
            />
          </CardHeader>
          <div className="chart-legend">
            <span><i style={{ background: 'var(--exp)' }} />{t('expense')}</span>
            <span><i style={{ background: 'var(--inc)' }} />{t('income')}</span>
          </div>
          <LineChart
            labels={labels}
            series={[
              { key: 'in', color: dark ? '#2ee59d' : '#0f9f6e', values: chart.map((p) => p.income) },
              { key: 'ex', color: dark ? '#ff5c6c' : '#e5384b', values: chart.map((p) => p.expense) }
            ]}
            ariaLabel={t('overview')}
          />
        </Card>
      </div>

      <div className="grid2">
        {featured ? (
          <Card>
            <CardHeader icon={<Target size={19} />} title={t('nav_goals')} />
            <div className="goal-feature">
              <div className="body">
                <b className="block text-[16px]">{featured.g.name}</b>
                <div className="text-[14px] my-1">{t('goal_completed', { p: digits(Math.min(100, Math.round(featured.ratio * 100))) })}</div>
                <ProgressBar ratio={featured.ratio} color="linear-gradient(90deg,#2ee59d,#18b87a)" />
                <div className="text-[13px] mt-2">
                  <bdi dir="ltr">{num(featured.saved)}</bdi> {t('of')} <bdi dir="ltr">{num(featured.g.target)}</bdi> {unit}
                </div>
              </div>
              <div
                className="img"
                style={featured.g.imageId && data.images.get(featured.g.imageId) ? { backgroundImage: `url(${data.images.get(featured.g.imageId)})` } : { background: `linear-gradient(135deg, ${featured.g.color}55, transparent)` }}
                aria-hidden="true"
              >
                {!(featured.g.imageId && data.images.get(featured.g.imageId)) && '🎯'}
              </div>
            </div>
            <button type="button" className="btn btn-primary w-full mt-3" onClick={() => navigate('goals')}>
              {t('view_details')} {lang === 'fa' ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
            </button>
          </Card>
        ) : (
          <AccountsCard />
        )}
        <Card className="m-first">
          <CardHeader icon={<History size={19} />} title={t('recent')}>
            <button type="button" className="link" onClick={() => navigate('transactions')}>
              {lang === 'fa' ? <ArrowLeft size={15} /> : null}
              {t('view_all')}
              {lang === 'en' ? <ArrowRight size={15} /> : null}
            </button>
          </CardHeader>
          {m.recent.length ? m.recent.map((x) => <TxnRow key={x.id} x={x} onOpen={setOpen} showCategory={false} />) : <Empty />}
        </Card>
      </div>

      <div className="grid2">
        {featured ? <AccountsCard /> : <div className="hidden md:block" />}
        <Card>
          <CardHeader icon={<CalendarDays size={19} />} title={t('bills_upcoming')}>
            <button type="button" className="link" onClick={() => navigate('recurring')}>{t('view_all')}</button>
          </CardHeader>
          {alerts.map(({ b, s }) => (
            <div key={b.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] text-[14px]">
              <TriangleAlert size={17} className={s.state === 'over' ? 'exp' : 'text-[#ffb82e]'} />
              <span className="flex-1 truncate">{b.name}</span>
              <span className={`badge ${s.state === 'over' ? 'bad' : 'warn'}`}>{t(s.state === 'over' ? 'budget_over' : 'budget_near')} · {digits(Math.round(s.ratio * 100))}%</span>
            </div>
          ))}
          {due.map((r) => (
            <div key={r.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] flex-wrap">
              <span className="badge bad">{t('due_now')}</span>
              <span className="min-w-0 truncate text-[14px]" style={{ flex: '1 1 150px' }}>{r.description || catName(catById.get(r.categoryId))} · {app.date(r.nextDate)}</span>
              <Money value={r.amount} className="text-[13.5px] font-bold" />
              {r.lastError === 'insufficient' && <span className="badge bad">{t('insufficient_rec')}</span>}
              <span className="flex gap-1">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => post(r.id, true)}>{t('post_now')}</button>
                <button type="button" className="btn btn-sm" onClick={() => post(r.id, false)}>{t('skip')}</button>
              </span>
            </div>
          ))}
          {upcoming.map((r) => (
            <div key={r.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)]">
              <span className="badge">{t('upcoming')}</span>
              <span className="flex-1 min-w-0 truncate text-[14px]">{r.description || catName(catById.get(r.categoryId))} · {app.date(r.nextDate)}</span>
              <Money value={r.amount} className="text-[13.5px] font-bold" />
            </div>
          ))}
          {debtDue.map((d) => (
            <button type="button" key={d.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] w-full text-start" onClick={() => navigate('debts', { id: d.id })}>
              <span className={`badge ${d.dueDate < today ? 'bad' : 'warn'}`}>{d.dueDate < today ? t('overdue') : t(d.kind === 'owe' ? 'debt_owe' : 'debt_owed')}</span>
              <span className="flex-1 min-w-0 truncate text-[14px]">{d.person}{d.description ? ` · ${d.description}` : ''} · {app.date(d.dueDate)}</span>
              <Money value={debtRemaining(d, data.debtPayments)} className={`text-[13.5px] font-bold ${d.kind === 'owe' ? 'exp' : 'inc'}`} />
            </button>
          ))}
          {!alerts.length && !due.length && !upcoming.length && !debtDue.length && <Empty />}
        </Card>
      </div>
      {data.debts.length > 0 && <DebtsCard />}
      {open && <TxnDetails x={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function DebtsCard() {
  const { t, data, today, navigate, digits, lang } = useApp();
  const s = debtTotals(data.debts, data.debtPayments, today);
  const fig = (label: string, v: number, cls: string, sign: '' | '+' | '-' = '') => (
    <div className="min-w-0" style={{ flex: '1 1 120px' }}>
      <div className="muted text-[12.5px]">{label}</div>
      <Money value={Math.abs(v)} sign={sign} className={`font-extrabold text-[16px] ${cls}`} />
    </div>
  );
  return (
    <Card className="mb-4">
      <CardHeader icon={<HandCoins size={19} />} title={t('nav_debts')}>
        {s.overdue > 0 && <span className="badge bad">{t('debts_overdue_n', { n: digits(s.overdue) })}</span>}
        <button type="button" className="link" onClick={() => navigate('debts')}>
          {t('view_all')} {lang === 'fa' ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
        </button>
      </CardHeader>
      <div className="flex gap-3 flex-wrap">
        {fig(t('total_owe'), s.owe, 'exp')}
        {fig(t('total_owed'), s.owed, 'inc')}
        {fig(t('debt_net'), s.net, s.net < 0 ? 'exp' : s.net > 0 ? 'inc' : '', s.net > 0 ? '+' : s.net < 0 ? '-' : '')}
      </div>
    </Card>
  );
}

function AccountsCard() {
  const { t, data, balances, navigate, num, unit } = useApp();
  const active = data.accounts.filter((a) => !a.archived);
  const total = active.reduce((s, a) => s + Math.max(0, balances.get(a.id) ?? 0), 0);
  return (
    <Card>
      <CardHeader icon={<Wallet size={19} />} title={t('accounts_overview')}>
        <button type="button" className="link" onClick={() => navigate('accounts')}>{t('view_all')}</button>
      </CardHeader>
      {active.length ? (
        active.map((a) => {
          const b = balances.get(a.id) ?? 0;
          return (
            <div key={a.id} className="mb-3">
              <div className="flex items-center gap-2 text-[14px] mb-1">
                <i className="w-2.5 h-2.5 rounded-full flex-none" style={{ background: a.color }} />
                <span className="flex-1 truncate">{a.name}</span>
                <b className={b < 0 ? 'exp' : ''}><bdi dir="ltr">{b < 0 ? '-' : ''}{num(Math.abs(b))}</bdi> <small className="muted">{unit}</small></b>
              </div>
              <ProgressBar ratio={total > 0 ? Math.max(0, b) / total : 0} color={a.color} />
            </div>
          );
        })
      ) : (
        <Empty />
      )}
    </Card>
  );
}
