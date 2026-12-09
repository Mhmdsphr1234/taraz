import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useApp } from '../hooks/app';
import { useDebounced } from '../hooks/useDebounced';
import { Card, Empty, Field, PageHeader } from '../components/ui';
import { AccountSelect, DateInput } from '../components/inputs';
import { TxnRow } from '../components/TxnRow';
import { TxnDetails } from '../components/TxnForm';
import { normalizeDigits } from '../lib/money';
import type { Txn } from '../lib/types';

type Sort = 'd-' | 'd+' | 'a-' | 'a+';
const PAGE = 100;

export default function Transactions() {
  const { t, data, route, openTxnForm, accById, catById, catName, date, digits, num } = useApp();
  const [q, setQ] = useState(route.params.q ?? '');
  const [type, setType] = useState(route.params.type ?? '');
  const [acc, setAcc] = useState(route.params.account ?? '');
  const [cat, setCat] = useState(route.params.category ?? '');
  const [from, setFrom] = useState(route.params.from ?? '');
  const [to, setTo] = useState(route.params.to ?? '');
  const [sort, setSort] = useState<Sort>('d-');
  const [n, setN] = useState(PAGE);
  const [open, setOpen] = useState<Txn | null>(null);
  const dq = useDebounced(q, 250);
  useEffect(() => { if (route.params.q !== undefined) setQ(route.params.q); }, [route.params.q]);
  useEffect(() => setN(PAGE), [dq, type, acc, cat, from, to, sort]);

  const rows = useMemo(() => {
    const needle = normalizeDigits(dq.trim().toLowerCase()).replace(/[,٬،]/g, '');
    const out = data.txns.filter((x) => {
      if (type && x.type !== type) return false;
      if (acc && x.fromAccountId !== acc && x.toAccountId !== acc) return false;
      if (cat && x.categoryId !== cat) return false;
      if (from && x.date < from) return false;
      if (to && x.date > to) return false;
      if (!needle) return true;
      if (String(x.amount).includes(needle)) return true;
      const hay = [
        x.description, x.note, x.tags.join(' '), accById.get(x.fromAccountId)?.name, accById.get(x.toAccountId)?.name,
        x.type === 'transfer' ? t('transfer') : catName(catById.get(x.categoryId)), date(x.date), x.date
      ].join(' ');
      return normalizeDigits(hay.toLowerCase()).includes(needle);
    });
    out.sort((a, b) => {
      const k = sort[0] === 'd' ? (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt) : a.amount - b.amount;
      return sort[1] === '-' ? -k : k;
    });
    return out;
  }, [data.txns, dq, type, acc, cat, from, to, sort, accById, catById, catName, date, t]);

  const totals = useMemo(() => {
    let inc = 0, exp = 0;
    for (const x of rows) { if (x.type === 'income') inc += x.amount; else if (x.type === 'expense') exp += x.amount; }
    return { inc, exp };
  }, [rows]);

  const anyFilter = q || type || acc || cat || from || to;
  return (
    <>
      <PageHeader title={t('nav_transactions')}>
        <button type="button" className="btn btn-primary" onClick={() => openTxnForm({})}><Plus size={18} /> {t('new_txn')}</button>
      </PageHeader>
      <Card className="mb-4">
        <label className="search mb-3" style={{ background: 'var(--field)' }}>
          <Search size={18} className="muted flex-none" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} autoFocus={!!route.params.q} />
        </label>
        <div className="filters">
          <Field label={t('type')}>
            <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t('all')}</option>
              <option value="income">{t('income')}</option>
              <option value="expense">{t('expense')}</option>
              <option value="transfer">{t('transfer')}</option>
            </select>
          </Field>
          <Field label={t('account')}>
            <AccountSelect accounts={data.accounts} value={acc} onChange={setAcc} allowAll />
          </Field>
          <Field label={t('category')}>
            <select className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">{t('all')}</option>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {catName(c)}</option>)}
            </select>
          </Field>
          <Field label={t('sort')}>
            <select className="select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="d-">{t('sort_date_desc')}</option>
              <option value="d+">{t('sort_date_asc')}</option>
              <option value="a-">{t('sort_amt_desc')}</option>
              <option value="a+">{t('sort_amt_asc')}</option>
            </select>
          </Field>
          <Field label={t('date_from')}><DateInput value={from} onChange={(v) => setFrom(v ?? '')} optional /></Field>
          <Field label={t('date_to')}><DateInput value={to} onChange={(v) => setTo(v ?? '')} optional /></Field>
        </div>
        <div className="flex items-center gap-3 flex-wrap text-[13.5px]">
          <span className="muted">{t('results', { n: digits(rows.length) })}</span>
          <span className="inc">+{num(totals.inc)}</span>
          <span className="exp">-{num(totals.exp)}</span>
          {anyFilter && (
            <button type="button" className="link" onClick={() => { setQ(''); setType(''); setAcc(''); setCat(''); setFrom(''); setTo(''); }}>
              <X size={15} /> {t('clear_filters')}
            </button>
          )}
        </div>
      </Card>
      <Card>
        {rows.length ? rows.slice(0, n).map((x) => <TxnRow key={x.id} x={x} onOpen={setOpen} actions />) : <Empty />}
        {rows.length > n && (
          <button type="button" className="btn w-full mt-3" onClick={() => setN(n + PAGE * 2)}>
            {t('show_more')} ({digits(rows.length - n)})
          </button>
        )}
      </Card>
      {open && <TxnDetails x={open} onClose={() => setOpen(null)} />}
    </>
  );
}
