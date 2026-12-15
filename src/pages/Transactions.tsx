import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useApp } from '../hooks/app';
import { useDebounced } from '../hooks/useDebounced';
import { Card, Empty, Field, PageHeader } from '../components/ui';
import { AccountSelect, DateInput } from '../components/inputs';
import { DebtMoveRow, TxnRow, useMoveLabel } from '../components/TxnRow';
import { TxnDetails } from '../components/TxnForm';
import { normalizeDigits } from '../lib/money';
import type { Txn } from '../lib/types';
import type { DebtMove } from '../lib/debts';

type Item = { k: 't'; x: Txn } | { k: 'd'; x: DebtMove };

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

  const moveLabel = useMoveLabel();
  const rows = useMemo(() => {
    const needle = normalizeDigits(dq.trim().toLowerCase()).replace(/[,٬،]/g, '');
    const out = (type === 'debt' ? [] : data.txns).filter((x) => {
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
    // account movements of debts & receivables (shown with "all types" or their own filter; no category)
    const moves = (type && type !== 'debt') || cat ? [] : data.debtMoves.filter((m) => {
      if (acc && m.fromAccountId !== acc && m.toAccountId !== acc) return false;
      if (from && m.date < from) return false;
      if (to && m.date > to) return false;
      if (!needle) return true;
      if (String(m.amount).includes(needle)) return true;
      const hay = [moveLabel(m), m.description, accById.get(m.fromAccountId || m.toAccountId)?.name, t('debt_movement'), date(m.date), m.date].join(' ');
      return normalizeDigits(hay.toLowerCase()).includes(needle);
    });
    const items: Item[] = [...out.map((x): Item => ({ k: 't', x })), ...moves.map((x): Item => ({ k: 'd', x }))];
    items.sort((p, q) => {
      const a = p.x, b = q.x;
      const k = sort[0] === 'd' ? (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt) : a.amount - b.amount;
      return sort[1] === '-' ? -k : k;
    });
    return items;
  }, [data.txns, data.debtMoves, dq, type, acc, cat, from, to, sort, accById, catById, catName, date, t, moveLabel]);

  const totals = useMemo(() => {
    let inc = 0, exp = 0;
    // debt movements are never income or expense
    for (const { k, x } of rows) { if (k !== 't') continue; if (x.type === 'income') inc += x.amount; else if (x.type === 'expense') exp += x.amount; }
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
              {data.debtMoves.length > 0 && <option value="debt">{t('debt_movement')}</option>}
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
          <span className="font-semibold">-{num(totals.exp)}</span>
          {anyFilter && (
            <button type="button" className="link" onClick={() => { setQ(''); setType(''); setAcc(''); setCat(''); setFrom(''); setTo(''); }}>
              <X size={15} /> {t('clear_filters')}
            </button>
          )}
        </div>
      </Card>
      <Card>
        {rows.length ? rows.slice(0, n).map((it) => (it.k === 't' ? <TxnRow key={it.x.id} x={it.x} onOpen={setOpen} actions /> : <DebtMoveRow key={it.x.id} m={it.x} />)) : <Empty />}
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
