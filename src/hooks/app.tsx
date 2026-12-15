// Central app context: settings, live data (Dexie live queries), formatting, i18n, navigation,
// toasts, confirm dialogs and the transaction form launcher.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { AppError, DEFAULT_SETTINGS, DEFAULT_SYNC, getSettings, getSyncSettings } from '../db/repo';
import { DEFAULT_CATEGORIES } from '../lib/defaults';
import { translate, type I18nKey } from '../lib/i18n';
import { computeBalances } from '../lib/ledger';
import { sortAccounts } from '../lib/accounts';
import { fmtDigits, formatCompact, formatNumber, unitName, type NumFmt } from '../lib/money';
import { formatDate } from '../lib/format';
import { calOf, todayIso, weekStartOf } from '../lib/dates';
import { debtMoves, type DebtMove } from '../lib/debts';
import type { Account, Budget, Category, Currency, Debt, DebtPayment, Goal, GoalEntry, Recurring, Settings, SyncSettings, Txn } from '../lib/types';
import { useRoute, type Route } from './route';

export interface Data {
  accounts: Account[];
  categories: Category[];
  txns: Txn[];
  budgets: Budget[];
  recurring: Recurring[];
  goals: Goal[];
  goalEntries: GoalEntry[];
  images: Map<string, string>;
  debts: Debt[];
  debtPayments: DebtPayment[];
  /** account movements caused by debts (derived; balances only, never income/expense) */
  debtMoves: DebtMove[];
  /** transactions + debt movements: use ONLY for balances / balance history, never for income/expense */
  ledger: Txn[];
}

export interface TxnFormRequest {
  type?: Txn['type'];
  edit?: Txn;
  duplicate?: Txn;
  date?: string;
}

export interface ConfirmOpts {
  title?: string;
  message: string;
  danger?: boolean;
  confirmLabel?: string;
}

interface Ctx {
  ready: boolean;
  settings: Settings;
  sync: SyncSettings;
  currency: Currency | null;
  lang: Settings['lang'];
  cal: ReturnType<typeof calOf>;
  weekStart: number;
  today: string;
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
  nf: NumFmt;
  num: (n: number) => string;
  digits: (s: string | number) => string;
  compact: (n: number) => string;
  unit: string;
  date: (iso: string) => string;
  data: Data;
  balances: Map<string, number>;
  accById: Map<string, Account>;
  catById: Map<string, Category>;
  catName: (c?: Category) => string;
  route: Route;
  navigate: (path: string, params?: Record<string, string>) => void;
  toast: (msg: string, kind?: 'ok' | 'bad') => void;
  errorToast: (e: unknown) => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
  txnForm: TxnFormRequest | null;
  openTxnForm: (r?: TxnFormRequest) => void;
  closeTxnForm: () => void;
  confirmState: (ConfirmOpts & { resolve: (v: boolean) => void }) | null;
  toastState: { msg: string; kind: 'ok' | 'bad'; id: number } | null;
}

const AppContext = createContext<Ctx | null>(null);

const live = <T extends { deleted: 0 | 1 }>(rows: T[] | undefined) => (rows ?? []).filter((r) => !r.deleted);

export function AppProvider({ children }: { children: ReactNode }) {
  const settings = useLiveQuery(() => getSettings(db), [], undefined);
  const sync = useLiveQuery(() => getSyncSettings(db), [], undefined);
  const profile = useLiveQuery(() => db.profile.get('profile'), [], null);
  const accounts = useLiveQuery(() => db.accounts.toArray(), []);
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const txns = useLiveQuery(() => db.transactions.toArray(), []);
  const budgets = useLiveQuery(() => db.budgets.toArray(), []);
  const recurring = useLiveQuery(() => db.recurring.toArray(), []);
  const goals = useLiveQuery(() => db.goals.toArray(), []);
  const goalEntries = useLiveQuery(() => db.goalEntries.toArray(), []);
  const images = useLiveQuery(() => db.images.toArray(), []);
  const debts = useLiveQuery(() => db.debts.toArray(), []);
  const debtPayments = useLiveQuery(() => db.debtPayments.toArray(), []);
  const [route, navigate] = useRoute();
  const [today, setToday] = useState(todayIso());
  const [txnForm, setTxnForm] = useState<TxnFormRequest | null>(null);
  const [confirmState, setConfirmState] = useState<Ctx['confirmState']>(null);
  const [toastState, setToastState] = useState<Ctx['toastState']>(null);
  const toastTimer = useRef<number>();

  useEffect(() => {
    const id = window.setInterval(() => setToday(todayIso()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const s = settings ?? DEFAULT_SETTINGS;
  const lang = s.lang;
  const nf: NumFmt = useMemo(() => ({ lang, digits: s.digits }), [lang, s.digits]);
  const currency = profile?.currency ?? null;

  const data: Data = useMemo(() => {
    const liveDebts = live(debts);
    // settlements of deleted debts (possible after a sync merge) are ignored everywhere
    const debtIds = new Set(liveDebts.map((d) => d.id));
    const livePays = live(debtPayments).filter((p) => debtIds.has(p.debtId));
    const moves = debtMoves(liveDebts, livePays);
    const liveTxns = live(txns);
    return {
      // the user's card order (Cards tab) everywhere: pickers, dashboard, reports, exports
      accounts: sortAccounts(live(accounts)),
      categories: live(categories).sort((a, b) => a.order - b.order),
      txns: liveTxns,
      budgets: live(budgets),
      recurring: live(recurring),
      goals: live(goals),
      goalEntries: live(goalEntries),
      images: new Map(live(images).map((i) => [i.id, i.dataUrl] as [string, string])),
      debts: liveDebts,
      debtPayments: livePays,
      debtMoves: moves,
      ledger: moves.length ? [...liveTxns, ...moves] : liveTxns
    };
  }, [accounts, categories, txns, budgets, recurring, goals, goalEntries, images, debts, debtPayments]);
  const balances = useMemo(() => computeBalances(data.accounts, data.ledger), [data.accounts, data.ledger]);
  const accById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const t = useCallback((k: I18nKey, vars?: Record<string, string | number>) => translate(lang, k, vars), [lang]);
  const toast = useCallback((msg: string, kind: 'ok' | 'bad' = 'ok') => {
    window.clearTimeout(toastTimer.current);
    setToastState({ msg, kind, id: Date.now() });
    toastTimer.current = window.setTimeout(() => setToastState(null), 2800);
  }, []);
  const errorToast = useCallback(
    (e: unknown) => {
      if (e instanceof AppError) {
        const key = e.code as I18nKey;
        const vars = { ...e.params };
        if ('v' in vars) vars.v = formatNumber(Number(vars.v), nf);
        toast(translate(lang, key, vars) === key ? translate(lang, 'err_generic') : translate(lang, key, vars), 'bad');
      } else {
        console.error(e);
        toast(translate(lang, 'err_generic'), 'bad');
      }
    },
    [lang, nf, toast]
  );
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setConfirmState({ ...o, resolve })), []);

  const value: Ctx = {
    ready: settings !== undefined && sync !== undefined && profile !== null && accounts !== undefined && txns !== undefined && categories !== undefined,
    settings: s,
    sync: sync ?? DEFAULT_SYNC,
    currency,
    lang,
    cal: calOf(lang),
    weekStart: weekStartOf(lang),
    today,
    t,
    nf,
    num: (n) => formatNumber(n, nf),
    digits: (x) => fmtDigits(x, nf),
    compact: (n) => formatCompact(n, nf),
    unit: currency ? unitName(currency, lang) : '',
    date: (iso) => formatDate(iso, { lang, digits: s.digits, dateStyle: s.dateStyle }),
    data,
    balances,
    accById,
    catById,
    catName: (c) => (!c ? '—' : c.name || DEFAULT_CATEGORIES.find((d) => d.key === c.key)?.[lang] || '—'),
    route,
    navigate,
    toast,
    errorToast,
    confirm,
    txnForm,
    openTxnForm: (r = {}) => setTxnForm(r),
    closeTxnForm: () => setTxnForm(null),
    confirmState: confirmState ? { ...confirmState, resolve: (v: boolean) => { confirmState.resolve(v); setConfirmState(null); } } : null,
    toastState
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** Same context, or null outside the provider (pickers rendered in unit tests). */
export function useAppOptional(): Ctx | null {
  return useContext(AppContext);
}

export function useApp(): Ctx {
  const c = useContext(AppContext);
  if (!c) throw new Error('useApp outside provider');
  return c;
}
