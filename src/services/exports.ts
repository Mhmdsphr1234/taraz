// Builds CSV / XLSX exports from real records.
import { toCsv } from '../lib/csv';
import { buildXlsx, type Cell } from '../lib/xlsx';
import type { Account, Category, Currency, Debt, DebtPayment, Lang, Txn } from '../lib/types';
import { paidMap, peopleSummary, sortDebts } from '../lib/debts';
import { formatDate } from '../lib/format';
import { unitName } from '../lib/money';
import { translate } from '../lib/i18n';
import { DEFAULT_CATEGORIES } from '../lib/defaults';

export interface ExportCtx {
  lang: Lang;
  currency: Currency;
  accounts: Account[];
  categories: Category[];
}

function names(ctx: ExportCtx) {
  const acc = new Map(ctx.accounts.map((a) => [a.id, a.name]));
  const cat = new Map(ctx.categories.map((c) => [c.id, c.name || DEFAULT_CATEGORIES.find((d) => d.key === c.key)?.[ctx.lang] || '']));
  return { acc, cat };
}

export function txnTable(txns: Txn[], ctx: ExportCtx): Cell[][] {
  const t = (k: Parameters<typeof translate>[1]) => translate(ctx.lang, k);
  const { acc, cat } = names(ctx);
  const header: Cell[] = [t('date'), ctx.lang === 'fa' ? 'تاریخ میلادی' : 'ISO date', t('type'), `${t('amount')} (${unitName(ctx.currency, ctx.lang)})`, t('from_account'), t('to_account'), t('category'), t('description'), t('note'), t('tags')];
  const rows = [...txns]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
    .map((x): Cell[] => [
      formatDate(x.date, { lang: ctx.lang, digits: 'latin', dateStyle: 'short' }),
      x.date,
      t(x.type),
      x.amount,
      acc.get(x.fromAccountId) ?? '',
      acc.get(x.toAccountId) ?? '',
      x.type === 'transfer' ? '' : cat.get(x.categoryId) ?? '',
      x.description,
      x.note,
      x.tags.join('; ')
    ]);
  return [header, ...rows];
}

export function txnCsv(txns: Txn[], ctx: ExportCtx): string {
  return toCsv(txnTable(txns, ctx));
}

export function reportXlsx(sheets: Array<{ name: string; rows: Cell[][] }>, lang: Lang): Uint8Array {
  return buildXlsx(sheets.map((s) => ({ ...s, rtl: lang === 'fa', widths: s.rows[0]?.map((_, i) => (i === 7 ? 36 : 18)) })));
}

// ---------- debts & receivables ----------

export function debtTables(debts: Debt[], payments: DebtPayment[], ctx: ExportCtx, today: string): { debts: Cell[][]; payments: Cell[][]; people: Cell[][] } {
  const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate(ctx.lang, k, v);
  const u = unitName(ctx.currency, ctx.lang);
  const acc = new Map(ctx.accounts.map((a) => [a.id, a.name]));
  const fd = (iso: string) => (iso ? formatDate(iso, { lang: ctx.lang, digits: 'latin', dateStyle: 'short' }) : '');
  const paid = paidMap(payments);
  const byId = new Map(debts.map((d) => [d.id, d]));
  const head: Cell[] = [t('type'), t('person'), t('debt_reason'), `${t('amount')} (${u})`, `${t('settled_amount')} (${u})`, `${t('remaining')} (${u})`, t('status'), t('date'), t('due_date'), ctx.lang === 'fa' ? 'تاریخ میلادی' : 'ISO date', t('account'), t('note')];
  const rows = sortDebts(debts, payments).map((d): Cell[] => {
    const p = paid.get(d.id) ?? 0;
    const rem = Math.max(0, d.amount - p);
    const st = rem <= 0 ? t('debt_settled') : d.dueDate && d.dueDate < today ? t('overdue') : t('debt_open');
    return [t(d.kind === 'owe' ? 'debt_owe' : 'debt_owed'), d.person, d.description, d.amount, Math.min(p, d.amount), rem, st, fd(d.date), fd(d.dueDate), d.date, acc.get(d.accountId) ?? t('record_only'), d.note];
  });
  const pHead: Cell[] = [t('person'), t('debt_reason'), t('type'), `${t('amount')} (${u})`, t('date'), ctx.lang === 'fa' ? 'تاریخ میلادی' : 'ISO date', t('account'), t('note')];
  const pRows = [...payments]
    .filter((p) => byId.has(p.debtId))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
    .map((p): Cell[] => {
      const d = byId.get(p.debtId)!;
      return [d.person, d.description, t(d.kind === 'owe' ? 'pay_back' : 'receive'), p.amount, fd(p.date), p.date, acc.get(p.accountId) ?? t('record_only'), p.note];
    });
  const peHead: Cell[] = [t('person'), `${t('they_owe_you')} (${u})`, `${t('you_owe_them')} (${u})`, `${t('net')} (${u})`, t('open_debts'), t('overdue')];
  const peRows = peopleSummary(debts, payments, today).map((s): Cell[] => [s.name, s.owed, s.owe, s.net, s.open, s.overdue]);
  return { debts: [head, ...rows], payments: [pHead, ...pRows], people: [peHead, ...peRows] };
}

export function debtCsv(debts: Debt[], payments: DebtPayment[], ctx: ExportCtx, today: string): string {
  return toCsv(debtTables(debts, payments, ctx, today).debts);
}

export function debtXlsx(debts: Debt[], payments: DebtPayment[], ctx: ExportCtx, today: string): Uint8Array {
  const tb = debtTables(debts, payments, ctx, today);
  const t = (k: Parameters<typeof translate>[1]) => translate(ctx.lang, k);
  return buildXlsx([
    { name: t('debt_sheet'), rows: tb.debts, rtl: ctx.lang === 'fa', widths: tb.debts[0].map((_, i) => (i === 2 || i === 11 ? 32 : 16)) },
    { name: t('settlements'), rows: tb.payments, rtl: ctx.lang === 'fa', widths: tb.payments[0].map((_, i) => (i === 1 || i === 7 ? 32 : 16)) },
    { name: t('people'), rows: tb.people, rtl: ctx.lang === 'fa', widths: tb.people[0].map(() => 18) }
  ]);
}
