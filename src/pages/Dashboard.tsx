import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, CalendarDays, ChevronLeft, ChevronRight, CreditCard, History, Moon, PieChart, Search, Settings as SettingsIcon, Sun, Target, Wallet, Bell, TriangleAlert, HandCoins, PiggyBank, CalendarRange } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Empty, Money, ProgressBar, Segmented } from '../components/ui';
import { Donut, LineChart, Ring, Sparkline } from '../components/charts';
import { TxnRow } from '../components/TxnRow';
import { TxnDetails } from '../components/TxnForm';
import { isDarkTheme } from '../components/Shell';
import { monthRange, addDays, addMonthsStart, parts } from '../lib/dates';
import { periodTotals, totalBalance } from '../lib/ledger';
import { balanceHistory, monthOverMonth, series, type ChartMode } from '../lib/reports';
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
  if (v === null) return <span className="delta muted">—</span>;
  const good = invert ? v <= 0 : v >= 0;
  return (
    <span className={`delta ${good ? 'up' : 'down'}`} title={t('vs_prev')}>
      <bdi dir="ltr">{v >= 0 ? '↑' : '↓'} {v > 0 ? '+' : ''}{digits(v)}%</bdi>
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

  const spark = useMemo(
    () => balanceHistory(data.accounts, data.ledger, null, addMonthsStart(today, -6, cal), today, cal, 7).map((h) => h.balance),
    [data.accounts, data.ledger, today, cal]
  );
  const budgets = data.budgets.map((b) => ({ b, s: budgetStatus(b, data.txns, today, { cal, weekStart }) })).filter((x) => x.s.state !== 'inactive').slice(0, 4);
  const bell = due.length + alerts.length + debtOverdue > 0;
  const More = lang === 'fa' ? ChevronLeft : ChevronRight;
  const allLink = (page: Parameters<typeof navigate>[0]) => (
    <button type="button" className="link" onClick={() => navigate(page)}>
      {t('view_all')} <More size={15} />
    </button>
  );
  const totalStr = num(Math.abs(total));
  const incStr = num(m.tot.income);
  const expStr = num(m.tot.expense);

  return (
    <>
      <header className="dash-top">
        <div className="greet">
          <h1>
            {t('hello')}{name ? ` ${name}` : ''}{name ? t('hello_suffix') : ''}! <span aria-hidden="true">👋</span>
          </h1>
          <p>
            {formatDateFull(today, nf)} · {lang === 'fa' ? `${digits(gp.d)} ${FA_GREG[gp.m - 1]} ${digits(gp.y)}` : (() => { const j = parts(today, 'jalali'); return `${j.d} ${['Farvardin','Ordibehesht','Khordad','Tir','Mordad','Shahrivar','Mehr','Aban','Azar','Dey','Bahman','Esfand'][j.m - 1]} ${j.y}`; })()}
          </p>
        </div>
        <label className="dash-search desk-only">
          <span className="search">
            <Search size={18} className="muted flex-none" />
            <input
              type="search"
              placeholder={t('search')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && navigate('transactions', q.trim() ? { q: q.trim() } : {})}
              aria-label={t('search')}
            />
          </span>
        </label>
        <div className="dash-acts chrome">
          <button type="button" className="btn btn-icon bub desk-only" aria-label={t('dark_mode')} title={t('dark_mode')} onClick={() => updateSettings(db, { theme: dark ? 'light' : 'dark' })}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <button type="button" className="btn btn-icon bub relative" aria-label={t('nav_calendar')} title={t('nav_calendar')} onClick={() => navigate('calendar')}>
            <Bell size={19} />
            {bell && <span className="absolute top-2 end-2 w-2 h-2 rounded-full" style={{ background: 'var(--exp)' }} />}
          </button>
          <button type="button" className="btn btn-icon bub desk-only" aria-label={t('nav_settings')} title={t('nav_settings')} onClick={() => navigate('settings')}>
            <SettingsIcon size={19} />
          </button>
        </div>
      </header>
      <label className="search dash-search mob-only">
        <Search size={18} className="muted flex-none" />
        <input
          type="search"
          placeholder={t('search')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && navigate('transactions', q.trim() ? { q: q.trim() } : {})}
          aria-label={t('search')}
        />
      </label>

      <div className="dash">
        <div className="dash-col">
          <section className="card hero dash-hero g-bal b-hero">
            <div className="lbl">{t('stat_balance')}</div>
            <button type="button" className="hero-bal" onClick={() => navigate('accounts')}>
              <b className={totalStr.length > 13 ? 'long' : ''}><bdi dir="ltr">{total < 0 ? '-' : ''}{totalStr}</bdi></b>
              <small>{unit}</small>
            </button>
            <span className="chip-s"><CreditCard size={13} /> {digits(active.length)} {t('nav_accounts')}</span>
            <Sparkline values={spark} />
            <div className="split">
              <button type="button" className="g-in" onClick={() => navigate('reports')}>
                <span className="ico inc"><ArrowDownLeft size={17} /></span>
                <span className="min-w-0">
                  <small>{t('stat_income')}</small>
                  <strong className={incStr.length > 11 ? 'long' : ''}><bdi dir="ltr">{incStr}</bdi></strong>
                  <Delta v={m.mom.income} />
                </span>
              </button>
              <button type="button" className="g-ex" onClick={() => navigate('reports')}>
                <span className="ico exp"><ArrowUpRight size={17} /></span>
                <span className="min-w-0">
                  <small>{t('stat_expense')}</small>
                  <strong className={expStr.length > 11 ? 'long' : ''}><bdi dir="ltr">{expStr}</bdi></strong>
                  <Delta v={m.mom.expense} invert />
                </span>
              </button>
            </div>
          </section>

          {goals.length > 0 ? (
            <button type="button" className="card sum-row b-sum" onClick={() => navigate('goals')}>
              <span className="ico"><Target size={19} /></span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 text-[14px] font-semibold">{t('goals_card')}</span>
                <span className="muted block text-[12.5px] mb-1.5">{t('goals_active', { a: digits(activeGoals.length), b: digits(goals.length) })}</span>
                <ProgressBar ratio={goalRatio} />
              </span>
              <More size={18} className="muted flex-none" />
            </button>
          ) : (
            <div className="card sum-row b-sum">
              <span className="ico"><PiggyBank size={19} /></span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 text-[14px] flex-wrap">
                  <span className="font-semibold">{t('stat_net')}</span>
                  <Money value={m.tot.net} className="ms-auto font-bold" />
                </span>
                <span className="block my-1.5"><ProgressBar ratio={rate / 100} /></span>
                <span className="muted text-[12px]">{t('savings_rate')}: {digits(rate)}%</span>
              </span>
            </div>
          )}

          <Card className="b-chart">
            <CardHeader icon={<BarChart3 size={18} />} title={t('overview')}>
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
              <span><i style={{ background: 'var(--inc)' }} />{t('income')}</span>
              <span><i style={{ background: 'var(--mu)' }} />{t('expense')}</span>
            </div>
            <LineChart
              labels={labels}
              series={[
                { key: 'in', color: 'var(--inc)', values: chart.map((p) => p.income) },
                { key: 'ex', color: 'var(--mu)', values: chart.map((p) => p.expense) }
              ]}
              height={210}
              ariaLabel={t('overview')}
            />
          </Card>

          <Card className="b-txn">
            <CardHeader icon={<History size={18} />} title={t('recent')}>{allLink('transactions')}</CardHeader>
            {m.recent.length ? m.recent.map((x) => <TxnRow key={x.id} x={x} onOpen={setOpen} showCategory={false} />) : <Empty />}
          </Card>

          <Card className="b-cat">
            <CardHeader icon={<PieChart size={18} />} title={t('exp_categories')} />
            {m.slices.length ? <Donut slices={m.slices} center={compact(m.tot.expense)} sub={unit} /> : <Empty />}
          </Card>
        </div>

        <div className="dash-col">
          {budgets.length > 0 && (
            <Card className="b-bud">
              <CardHeader icon={<CalendarRange size={18} />} title={t('nav_budgets')}>{allLink('budgets')}</CardHeader>
              <div className="rings">
                {budgets.map(({ b, s: st }) => {
                  const color = st.state === 'over' ? 'var(--exp)' : st.state === 'near' ? 'var(--warn)' : 'var(--ac)';
                  const pct = Math.round(Math.min(st.ratio, 9.99) * 100);
                  return (
                    <button type="button" key={b.id} className="bring" onClick={() => navigate('budgets')} title={`${b.name} · ${digits(pct)}%`}>
                      <Ring ratio={st.ratio} color={color}><bdi dir="ltr" style={{ color }}>{digits(pct)}%</bdi></Ring>
                      <b>{b.name}</b>
                      <small className={st.remaining < 0 ? 'over' : ''}>{st.remaining < 0 ? t('over_by') : <bdi dir="ltr">{compact(st.remaining)}</bdi>}</small>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          <Card className="b-up">
            <CardHeader icon={<CalendarDays size={18} />} title={t('bills_upcoming')}>{allLink('recurring')}</CardHeader>
            {alerts.map(({ b, s }) => (
              <div key={b.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] text-[14px]">
                <TriangleAlert size={17} className={s.state === 'over' ? 'exp' : 'text-[var(--warn)]'} />
                <span className="flex-1 truncate">{b.name}</span>
                <span className={`badge ${s.state === 'over' ? 'bad' : 'warn'}`}>{t(s.state === 'over' ? 'budget_over' : 'budget_near')} · {digits(Math.round(s.ratio * 100))}%</span>
              </div>
            ))}
            {due.map((r) => (
              <div key={r.id} className="flex items-center gap-2 py-2 border-b border-[var(--line)] flex-wrap">
                <span className="badge warn">{t('due_now')}</span>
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

          {featured && (
            <Card className="b-goal">
              <CardHeader icon={<Target size={18} />} title={t('nav_goals')} />
              <div className="goal-feature">
                <div className="body">
                  <b className="block text-[15px]">{featured.g.name}</b>
                  <div className="text-[13.5px] my-1 muted">{t('goal_completed', { p: digits(Math.min(100, Math.round(featured.ratio * 100))) })}</div>
                  <ProgressBar ratio={featured.ratio} />
                  <div className="text-[13px] mt-2">
                    <bdi dir="ltr">{num(featured.saved)}</bdi> {t('of')} <bdi dir="ltr">{num(featured.g.target)}</bdi> <span className="muted">{unit}</span>
                  </div>
                </div>
                <div
                  className="img"
                  style={featured.g.imageId && data.images.get(featured.g.imageId) ? { backgroundImage: `url(${data.images.get(featured.g.imageId)})` } : { background: `linear-gradient(135deg, ${featured.g.color}40, transparent)` }}
                  aria-hidden="true"
                >
                  {!(featured.g.imageId && data.images.get(featured.g.imageId)) && '🎯'}
                </div>
              </div>
              <button type="button" className="btn w-full mt-3" onClick={() => navigate('goals')}>
                {t('view_details')} {lang === 'fa' ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
              </button>
            </Card>
          )}

          {data.debts.length > 0 && <DebtsCard />}
          <AccountsCard />
        </div>
      </div>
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
      <Money value={Math.abs(v)} sign={sign} className={`font-bold text-[16px] ${cls}`} />
    </div>
  );
  return (
    <Card className="b-debt">
      <CardHeader icon={<HandCoins size={18} />} title={t('nav_debts')}>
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
    <Card className="b-acc">
      <CardHeader icon={<Wallet size={18} />} title={t('accounts_overview')}>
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
