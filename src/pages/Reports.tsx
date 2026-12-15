import { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useApp } from '../hooks/app';
import { Card, CardHeader, Empty, Field, Money, PageHeader, Segmented } from '../components/ui';
import { AccountSelect, DateInput } from '../components/inputs';
import { BarChart, HBars, LineChart } from '../components/charts';
import { addDays, addMonthsStart, monthName, monthRange, yearRange } from '../lib/dates';
import { balanceHistory, daysInRange, matchesFilter, summarize } from '../lib/reports';
import { budgetStatus } from '../lib/budget';
import { formatDate } from '../lib/format';
import { downloadBlob, stamp } from '../services/download';
import { debtTables, reportXlsx, txnCsv, txnTable } from '../services/exports';
import { debtTotals } from '../lib/debts';
import type { Cell } from '../lib/xlsx';

type Preset = 'this_month' | 'last_month' | 'this_year' | 'last_year' | 'custom';

export default function Reports() {
  const app = useApp();
  const { t, data, today, cal, weekStart, lang, digits, catById, catName, currency, toast, date, unit } = app;
  const [preset, setPreset] = useState<Preset>('this_month');
  const [cFrom, setCFrom] = useState(monthRange(today, cal)[0]);
  const [cTo, setCTo] = useState(today);
  const [acc, setAcc] = useState('');
  const [cat, setCat] = useState('');

  const [from, to] = useMemo((): [string, string] => {
    if (preset === 'this_month') return monthRange(today, cal);
    if (preset === 'last_month') return monthRange(addMonthsStart(today, -1, cal), cal);
    if (preset === 'this_year') return yearRange(today, cal);
    if (preset === 'last_year') return yearRange(addDays(yearRange(today, cal)[0], -1), cal);
    return cFrom <= cTo ? [cFrom, cTo] : [cTo, cFrom];
  }, [preset, today, cal, cFrom, cTo]);

  const filter = useMemo(() => ({ from, to, accountIds: acc ? new Set([acc]) : undefined, categoryIds: cat ? new Set([cat]) : undefined }), [from, to, acc, cat]);
  const s = useMemo(() => summarize(data.txns, filter, cal), [data.txns, filter, cal]);
  const annual = useMemo(() => summarize(data.txns, { ...filter, from: undefined, to: undefined }, cal), [data.txns, filter, cal]);
  const hist = useMemo(() => balanceHistory(data.accounts, data.ledger, acc ? new Set([acc]) : null, addMonthsStart(to, -11, cal), to, cal, 12), [data.accounts, data.ledger, acc, from, to, cal]);
  const filtered = useMemo(() => data.txns.filter((x) => matchesFilter(x, filter)), [data.txns, filter]);

  const catItems = (m: Map<string, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => {
      const c = catById.get(id);
      return { label: `${c?.icon ?? ''} ${catName(c)}`, value: v, color: c?.color ?? '#888', right: <><Money value={v} /> · {digits(Math.round((v / Math.max(1, [...m.values()].reduce((a, b) => a + b, 0))) * 100))}%</> };
    });

  const months = [...s.byMonth.keys()].sort();
  const years = [...annual.byYear.keys()].sort().slice(-6);
  const days = daysInRange(from > addDays(to, -61) ? from : addDays(to, -61), to, 62);
  const mLabel = (k: string) => { const [y, m] = k.split('-').map(Number); return `${monthName(m, lang, true)}${months.length > 12 || preset === 'custom' ? ' ' + digits(String(y).slice(-2)) : ''}`; };
  const budgets = data.budgets.map((b) => ({ b, st: budgetStatus(b, data.txns, to < today ? to : today, { cal, weekStart }) }));

  const ctx = { lang, currency: currency!, accounts: data.accounts, categories: data.categories };
  const fileBase = `taraz-report_${from}_${to}`;
  const summaryRows: Cell[][] = [
    [t('report_title'), ''],
    [t('report_range'), `${date(from)} – ${date(to)}`],
    [t('account'), acc ? app.accById.get(acc)?.name ?? '' : t('all')],
    [t('category'), cat ? catName(catById.get(cat)) : t('all')],
    [`${t('total_income')} (${unit})`, s.income],
    [`${t('total_expense')} (${unit})`, s.expense],
    [`${t('net_cash_flow')} (${unit})`, s.net],
    [t('transactions_count'), s.count]
  ];
  const exportXlsx = () => {
    const byCat: Cell[][] = [[t('category'), t('type'), `${t('amount')} (${unit})`]];
    for (const [id, v] of s.expenseByCat) byCat.push([catName(catById.get(id)), t('expense'), v]);
    for (const [id, v] of s.incomeByCat) byCat.push([catName(catById.get(id)), t('income'), v]);
    const monthly: Cell[][] = [[t('month'), t('income'), t('expense'), t('net')], ...months.map((k) => [k, s.byMonth.get(k)!.income, s.byMonth.get(k)!.expense, s.byMonth.get(k)!.income - s.byMonth.get(k)!.expense] as Cell[])];
    const bud: Cell[][] = [[t('name'), t('budget_limit'), t('spent'), t('remaining'), t('status')], ...budgets.map(({ b, st }) => [b.name, st.limit, st.spent, st.remaining, t(st.state === 'over' ? 'budget_over' : st.state === 'near' ? 'budget_near' : st.state === 'ok' ? 'budget_ok' : 'budget_inactive')] as Cell[])];
    const bytes = reportXlsx([
      { name: lang === 'fa' ? 'خلاصه' : 'Summary', rows: summaryRows },
      { name: t('nav_transactions'), rows: txnTable(filtered, ctx) },
      { name: t('category'), rows: byCat },
      { name: t('monthly_comparison'), rows: monthly },
      { name: t('budget_performance'), rows: bud },
      ...(data.debts.length ? [{ name: t('debt_sheet'), rows: debtTables(data.debts, data.debtPayments, ctx, today).debts }] : [])
    ], lang);
    downloadBlob(bytes as BlobPart, `${fileBase}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast(t('done'));
  };

  return (
    <>
      <PageHeader title={t('nav_reports')}>
        <span className="flex gap-2 flex-wrap no-print">
          <button type="button" className="btn btn-sm" onClick={() => { downloadBlob(txnCsv(filtered, ctx), `${fileBase}.csv`, 'text/csv;charset=utf-8'); toast(t('done')); }}><FileText size={15} />{t('export_csv')}</button>
          <button type="button" className="btn btn-sm" onClick={exportXlsx}><FileSpreadsheet size={15} />{t('export_xlsx')}</button>
          <button type="button" className="btn btn-sm" onClick={() => window.print()} title={t('pdf_hint')}><Printer size={15} />{t('export_pdf')}</button>
        </span>
      </PageHeader>
      <div className="print-only mb-4">
        <h2 style={{ margin: 0 }}>{t('app')} — {t('report_title')}</h2>
        <div>{t('report_range')}: {date(from)} – {date(to)} · {t('generated')}: {date(today)} · {stamp()}</div>
      </div>
      <Card className="mb-4 no-print">
        <div className="mb-3">
          <Segmented<Preset> small scroll value={preset} onChange={setPreset} options={[
            { value: 'this_month', label: t('this_month') }, { value: 'last_month', label: t('last_month') }, { value: 'this_year', label: t('this_year') }, { value: 'last_year', label: t('last_year') }, { value: 'custom', label: t('custom') }
          ]} />
        </div>
        <div className="filters">
          {preset === 'custom' && <Field label={t('date_from')}><DateInput value={cFrom} onChange={(v) => v && setCFrom(v)} /></Field>}
          {preset === 'custom' && <Field label={t('date_to')}><DateInput value={cTo} onChange={(v) => v && setCTo(v)} /></Field>}
          <Field label={t('account')}><AccountSelect accounts={data.accounts} value={acc} onChange={setAcc} allowAll /></Field>
          <Field label={t('category')}>
            <select className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">{t('all')}</option>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {catName(c)}</option>)}
            </select>
          </Field>
        </div>
        <p className="muted text-[12.5px] m-0">{date(from)} – {date(to)} · {t('pdf_hint')}</p>
      </Card>

      <div className="stats">
        <div className="stat g-in"><div><span className="lbl">{t('total_income')}</span><span className="amt"><bdi dir="ltr">{app.num(s.income)}</bdi><small>{unit}</small></span></div></div>
        <div className="stat g-ex"><div><span className="lbl">{t('total_expense')}</span><span className="amt"><bdi dir="ltr">{app.num(s.expense)}</bdi><small>{unit}</small></span></div></div>
        <div className="stat g-net"><div><span className="lbl">{t('net_cash_flow')}</span><span className="amt"><bdi dir="ltr">{s.net < 0 ? '-' : ''}{app.num(Math.abs(s.net))}</bdi><small>{unit}</small></span></div></div>
        <div className="stat g-bal"><div><span className="lbl">{t('transactions_count')}</span><span className="amt">{digits(s.count)}</span></div></div>
      </div>

      <div className="grid gap-4 mb-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card><CardHeader title={t('spending_by_cat')} /><HBars items={catItems(s.expenseByCat)} empty={<Empty />} /></Card>
        <Card><CardHeader title={t('income_by_cat')} /><HBars items={catItems(s.incomeByCat)} empty={<Empty />} /></Card>
      </div>
      <div className="grid gap-4 mb-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card>
          <CardHeader title={t('monthly_comparison')} />
          {months.length ? <BarChart labels={months.map(mLabel)} a={months.map((k) => s.byMonth.get(k)!.income)} b={months.map((k) => s.byMonth.get(k)!.expense)} /> : <Empty />}
        </Card>
        <Card>
          <CardHeader title={t('annual_comparison')} />
          {years.length ? <BarChart labels={years.map((y) => digits(y))} a={years.map((k) => annual.byYear.get(k)!.income)} b={years.map((k) => annual.byYear.get(k)!.expense)} /> : <Empty />}
        </Card>
      </div>
      <div className="grid gap-4 mb-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))' }}>
        <Card>
          <CardHeader title={t('balance_history')} />
          <LineChart labels={hist.map((h) => mLabel(h.key))} series={[{ key: 'bal', color: 'var(--ac)', values: hist.map((h) => h.balance) }]} height={210} />
        </Card>
        <Card>
          <CardHeader title={t('daily_activity')} />
          <BarChart labels={days.map((d) => digits(formatDate(d, { lang, digits: 'latin', dateStyle: 'short' }).slice(-2)))} a={days.map((d) => s.byDay.get(d)?.income ?? 0)} b={days.map((d) => s.byDay.get(d)?.expense ?? 0)} height={190} />
        </Card>
      </div>
      {data.debts.length > 0 && (() => {
        const dt = debtTotals(data.debts, data.debtPayments, today);
        return (
          <Card className="mb-4">
            <CardHeader title={t('nav_debts')}>
              <button type="button" className="link no-print" onClick={() => app.navigate('debts')}>{t('view_all')}</button>
            </CardHeader>
            <div className="flex gap-4 flex-wrap text-[14px]">
              <span><span className="muted">{t('total_owe')}: </span><Money value={dt.owe} className="exp font-bold" /></span>
              <span><span className="muted">{t('total_owed')}: </span><Money value={dt.owed} className="inc font-bold" /></span>
              <span><span className="muted">{t('debt_net')}: </span><Money value={dt.net} sign={dt.net > 0 ? '+' : dt.net < 0 ? '-' : ''} className="font-bold" /></span>
              {dt.overdue > 0 && <span className="badge bad">{t('debts_overdue_n', { n: digits(dt.overdue) })}</span>}
            </div>
            <p className="muted text-[12.5px] mt-2 mb-0">{t('debt_not_income')}</p>
          </Card>
        );
      })()}
      <Card className="mb-4">
        <CardHeader title={t('budget_performance')} />
        {budgets.length ? (
          <div className="scroll-x">
            <table className="tbl">
              <thead><tr><th>{t('name')}</th><th>{t('period')}</th><th className="num">{t('budget_limit')}</th><th className="num">{t('spent')}</th><th className="num">{t('remaining')}</th><th>{t('status')}</th></tr></thead>
              <tbody>
                {budgets.map(({ b, st }) => (
                  <tr key={b.id}>
                    <td>{b.name}</td>
                    <td className="whitespace-nowrap">{date(st.start)} – {date(st.end)}</td>
                    <td className="num"><Money value={st.limit} unit={false} /></td>
                    <td className="num"><Money value={st.spent} unit={false} /></td>
                    <td className={`num ${st.remaining < 0 ? 'exp' : ''}`}><Money value={st.remaining} unit={false} /></td>
                    <td><span className={`badge ${st.state === 'over' ? 'bad' : st.state === 'near' ? 'warn' : 'good'}`}>{t(st.state === 'over' ? 'budget_over' : st.state === 'near' ? 'budget_near' : st.state === 'ok' ? 'budget_ok' : 'budget_inactive')} · {digits(Math.round(Math.min(st.ratio, 9.99) * 100))}%</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty />}
      </Card>
    </>
  );
}
