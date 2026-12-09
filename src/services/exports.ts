// Builds CSV / XLSX exports from real records.
import { toCsv } from '../lib/csv';
import { buildXlsx, type Cell } from '../lib/xlsx';
import type { Account, Category, Currency, Lang, Txn } from '../lib/types';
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
