// Demo data (about 1,000+ transactions over ~13 months) for trying the app and for performance tests.
// Built chronologically with a running balance so no account ever goes negative.
import type { TarazDB } from '../db/db';
import { getCurrency, putRecord, AppError } from '../db/repo';
import { defaultCategoryId } from '../lib/backupSchema';
import { addDays, addMonthsAnchored, todayIso, weekday } from '../lib/dates';
import { computeBalances } from '../lib/ledger';
import { debtMoves } from '../lib/debts';
import { anchorDayOf } from '../lib/recurring';
import type { Account, Budget, Debt, DebtPayment, Goal, GoalEntry, Lang, Recurring, Txn } from '../lib/types';
import { SYNC_TABLES } from '../lib/types';
import { uuid } from '../lib/uuid';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const D = {
  fa: {
    card: 'کارت ملت', bank: 'حساب بانک ملی', cash: 'کیف پول نقدی', savings: 'حساب پس‌انداز',
    salary: 'حقوق ماهانه', freelance: 'پروژه طراحی', food: ['خرید مواد غذایی', 'ناهار', 'کافه', 'نانوایی', 'میوه و تره‌بار'],
    transport: ['اسنپ', 'بنزین', 'مترو'], shopping: ['خرید لباس', 'لوازم خانه', 'خرید آنلاین'], bills: 'پرداخت قبض برق و گاز',
    internet: 'پرداخت قبض اینترنت', phone: 'شارژ تلفن همراه', fun: ['سینما', 'اشتراک فیلم', 'بازی'], health: 'داروخانه',
    rent: 'اجاره خانه', gift: 'دریافت از دوست', toSavings: 'انتقال به پس‌انداز', toCash: 'برداشت نقدی',
    p1: 'علی رضایی', p2: 'مریم احمدی', p3: 'رضا کریمی', d1: 'قرض برای خرید لپ‌تاپ', d2: 'قرض برای اجاره', d3: 'سهم شام دوستانه', d4: 'بلیت کنسرت',
    g1: 'خرید PS5', g2: 'سفر شمال', g3: 'صندوق اضطراری', b1: 'بودجه خوراک', b2: 'سرگرمی', b3: 'رفت‌وآمد هفتگی', electricity: 'قبض برق'
  },
  en: {
    card: 'Mellat card', bank: 'Melli bank account', cash: 'Cash wallet', savings: 'Savings account',
    salary: 'Monthly salary', freelance: 'Design project', food: ['Groceries', 'Lunch', 'Cafe', 'Bakery', 'Fruit market'],
    transport: ['Taxi', 'Fuel', 'Metro'], shopping: ['Clothes', 'Home goods', 'Online shopping'], bills: 'Electricity & gas bill',
    internet: 'Internet bill', phone: 'Mobile top-up', fun: ['Cinema', 'Streaming subscription', 'Games'], health: 'Pharmacy',
    rent: 'Rent', gift: 'From a friend', toSavings: 'Move to savings', toCash: 'Cash withdrawal',
    p1: 'Ali Rezaei', p2: 'Maryam Ahmadi', p3: 'Reza Karimi', d1: 'Loan for a laptop', d2: 'Loan for the rent', d3: 'Share of a dinner', d4: 'Concert ticket',
    g1: 'Buy a PS5', g2: 'Trip to the north', g3: 'Emergency fund', b1: 'Food budget', b2: 'Entertainment', b3: 'Weekly transport', electricity: 'Electricity bill'
  }
};

function goalImage(): string {
  if (typeof document === 'undefined') return '';
  try {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 240;
    const g = c.getContext('2d');
    if (!g) return '';
    const grd = g.createLinearGradient(0, 0, 320, 240);
    grd.addColorStop(0, '#1b2350');
    grd.addColorStop(1, '#0b1028');
    g.fillStyle = grd;
    g.fillRect(0, 0, 320, 240);
    // soft light behind a large game-controller glyph
    const glow = g.createRadialGradient(170, 120, 10, 170, 120, 150);
    glow.addColorStop(0, 'rgba(120,110,255,0.55)');
    glow.addColorStop(1, 'rgba(120,110,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 320, 240);
    g.font = '128px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🎮', 165, 128);
    return c.toDataURL('image/png');
  } catch {
    return '';
  }
}

/** Insert demo data into an already set-up database. Returns the number of transactions created. */
export async function seedDemo(db: TarazDB, lang: Lang, opts: { today?: string; months?: number; seed?: number } = {}): Promise<number> {
  const cur = await getCurrency(db);
  if (!cur) throw new AppError('err_generic');
  const k = cur === 'rial' ? 10 : 1;
  const L = D[lang];
  const r = rng(opts.seed ?? 1404);
  const today = opts.today ?? todayIso();
  const start = addMonthsAnchored(today, -(opts.months ?? 13), 1, 'gregorian');
  const now = Date.now();
  const mk = (p: Partial<Account> & { name: string }): Account => ({
    id: uuid(), version: 0, updatedAt: now, deleted: 0, type: 'bank', openingBalance: 0, description: '', color: '#6a5cf6', icon: '', createdAt: start, archived: 0, ...p
  });
  const card = mk({ name: L.card, type: 'card', openingBalance: 6_000_000 * k, color: '#6a5cf6' });
  const bank = mk({ name: L.bank, type: 'bank', openingBalance: 25_000_000 * k, color: '#2ee59d' });
  const cash = mk({ name: L.cash, type: 'cash', openingBalance: 1_500_000 * k, color: '#ffb82e' });
  const sav = mk({ name: L.savings, type: 'savings', openingBalance: 15_000_000 * k, color: '#4f7cff' });
  const accounts = [card, bank, cash, sav].map((a, order) => ({ ...a, order }));
  const bal = new Map(accounts.map((a) => [a.id, a.openingBalance]));
  const cat = (key: string) => defaultCategoryId(key);
  const txns: Txn[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const round = (n: number) => Math.round(n / 10_000) * 10_000 * k;
  const add = (type: Txn['type'], amount: number, date: string, from: string, to: string, categoryId: string, description: string) => {
    if (type !== 'income' && (bal.get(from) ?? 0) < amount) return;
    if (type !== 'income') bal.set(from, bal.get(from)! - amount);
    if (type !== 'expense') bal.set(to, bal.get(to)! + amount);
    txns.push({
      id: uuid(), version: 0, updatedAt: now, deleted: 0, type, amount, fromAccountId: type === 'income' ? '' : from, toAccountId: type === 'expense' ? '' : to,
      categoryId: type === 'transfer' ? '' : categoryId, description, note: '', tags: [], date, createdAt: now + txns.length, recurringId: ''
    });
  };
  let d = start;
  let n = 0;
  while (d <= today) {
    const dom = Number(d.slice(8, 10));
    const growth = 1 + n / 400; // gentle upward trend over the year
    if (dom === 1) add('income', round(15_500_000 * growth + r() * 3_000_000), d, '', card.id, cat('salary'), L.salary);
    if (dom === 2) add('expense', round(4_000_000), d, bank.id, '', cat('housing'), L.rent);
    if (dom === 3) add('transfer', round(2_000_000), d, card.id, sav.id, '', L.toSavings);
    if (dom === 5) add('income', round(3_000_000 * growth), d, '', bank.id, cat('salary'), L.salary);
    if (dom === 8 || dom === 22) add('transfer', round(1_000_000), d, card.id, cash.id, '', L.toCash);
    if (dom === 12) add('expense', round(420_000), d, card.id, '', cat('internet'), L.internet);
    if (dom === 14) add('expense', round(650_000 + r() * 500_000), d, card.id, '', cat('bills'), L.bills);
    if (dom === 18) add('expense', round(150_000), d, card.id, '', cat('phone'), L.phone);
    if (r() < 0.08) add('income', round(800_000 + r() * 2_500_000), d, '', bank.id, cat('freelance'), L.freelance);
    if (r() < 0.03) add('income', round(300_000 + r() * 1_200_000), d, '', cash.id, cat('gift'), L.gift);
    const foodN = r() < 0.4 ? 1 : 2;
    for (let i = 0; i < foodN; i += 1) add('expense', round(30_000 + r() * 130_000), d, r() < 0.3 ? cash.id : card.id, '', cat('food'), pick(L.food));
    if (r() < 0.55) add('expense', round(40_000 + r() * 160_000), d, r() < 0.5 ? cash.id : card.id, '', cat('transport'), pick(L.transport));
    if (weekday(d) === 4 && r() < 0.8) add('expense', round(200_000 + r() * 700_000), d, card.id, '', cat('shopping'), pick(L.shopping));
    if (r() < 0.1) add('expense', round(80_000 + r() * 300_000), d, card.id, '', cat('entertainment'), pick(L.fun));
    if (r() < 0.04) add('expense', round(200_000 + r() * 900_000), d, card.id, '', cat('health'), L.health);
    d = addDays(d, 1);
    n += 1;
  }
  const check = computeBalances(accounts, txns);
  for (const v of check.values()) if (v < 0) throw new AppError('err_generic');

  const goalImg = goalImage();
  const imageId = goalImg ? uuid() : '';
  const goals: Goal[] = [
    { id: uuid(), version: 0, updatedAt: now, deleted: 0, name: L.g1, target: 10_000_000 * k, targetDate: addDays(today, 120), description: '', imageId, color: '#6a5cf6', createdAt: now },
    { id: uuid(), version: 0, updatedAt: now + 1, deleted: 0, name: L.g2, target: 30_000_000 * k, targetDate: addDays(today, 200), description: '', imageId: '', color: '#2ee59d', createdAt: now + 1 },
    { id: uuid(), version: 0, updatedAt: now + 2, deleted: 0, name: L.g3, target: 20_000_000 * k, targetDate: '', description: '', imageId: '', color: '#ffb82e', createdAt: now + 2 }
  ];
  const entry = (goalId: string, amount: number, date: string, kind: GoalEntry['kind'] = 'deposit'): GoalEntry => ({
    id: uuid(), version: 0, updatedAt: now, deleted: 0, goalId, kind, amount, date, note: ''
  });
  const entries: GoalEntry[] = [
    entry(goals[0].id, 4_000_000 * k, addDays(today, -90)), entry(goals[0].id, 3_500_000 * k, addDays(today, -20)),
    entry(goals[1].id, 9_000_000 * k, addDays(today, -60)), entry(goals[1].id, 1_000_000 * k, addDays(today, -30), 'withdraw'),
    entry(goals[2].id, 20_000_000 * k, addDays(today, -150))
  ];
  const budget = (name: string, amount: number, keys: string[], period: Budget['period'], rollover: boolean): Budget => ({
    id: uuid(), version: 0, updatedAt: now, deleted: 0, name, amount: amount * k, categoryIds: keys.map(cat), period,
    startDate: addMonthsAnchored(today, -3, 1, 'gregorian'), endDate: '', rollover, createdAt: now
  });
  const budgets = [
    budget(L.b1, 9_000_000, ['food'], 'monthly', true),
    budget(L.b2, 1_000_000, ['entertainment'], 'monthly', false),
    budget(L.b3, 1_200_000, ['transport'], 'weekly', false)
  ];
  const cal = lang === 'fa' ? 'jalali' : 'gregorian';
  const rec = (p: Partial<Recurring> & Pick<Recurring, 'type' | 'amount' | 'description' | 'nextDate'>): Recurring => ({
    id: uuid(), version: 0, updatedAt: now, deleted: 0, fromAccountId: '', toAccountId: '', categoryId: '', frequency: 'monthly', interval: 1,
    calendar: cal, startDate: p.nextDate, endDate: '', anchorDay: anchorDayOf(p.nextDate, cal), enabled: true, mode: 'auto', remindDays: 3,
    lastError: '', createdAt: now, ...p
  });
  const recurring = [
    rec({ type: 'expense', amount: 4_000_000 * k, fromAccountId: bank.id, categoryId: cat('housing'), description: L.rent, nextDate: addDays(today, 6), mode: 'auto' }),
    rec({ type: 'expense', amount: 420_000 * k, fromAccountId: card.id, categoryId: cat('internet'), description: L.internet, nextDate: addDays(today, 2), mode: 'confirm' }),
    rec({ type: 'expense', amount: 780_000 * k, fromAccountId: card.id, categoryId: cat('bills'), description: L.electricity, nextDate: addDays(today, -1), mode: 'confirm' }),
    rec({ type: 'transfer', amount: 2_000_000 * k, fromAccountId: card.id, toAccountId: sav.id, description: L.toSavings, nextDate: addDays(today, 12), mode: 'auto' })
  ];

  const debt = (p: Partial<Debt> & Pick<Debt, 'kind' | 'person' | 'amount' | 'description' | 'date'>, i: number): Debt => ({
    id: uuid(), version: 0, updatedAt: now, deleted: 0, dueDate: '', note: '', accountId: '', createdAt: now + i, ...p, amount: p.amount * k
  });
  const debts: Debt[] = [
    debt({ kind: 'owed', person: L.p1, amount: 3_000_000, description: L.d1, date: addDays(today, -40), dueDate: addDays(today, 10), accountId: sav.id }, 1),
    debt({ kind: 'owe', person: L.p2, amount: 2_000_000, description: L.d2, date: addDays(today, -25), dueDate: addDays(today, -3), accountId: card.id }, 2),
    debt({ kind: 'owed', person: L.p3, amount: 450_000, description: L.d3, date: addDays(today, -6), dueDate: addDays(today, 4) }, 3),
    debt({ kind: 'owe', person: L.p1, amount: 800_000, description: L.d4, date: addDays(today, -60) }, 4)
  ];
  const pay = (d: Debt, amount: number, date: string, accountId = ''): DebtPayment => ({
    id: uuid(), version: 0, updatedAt: now, deleted: 0, debtId: d.id, amount: amount * k, date, note: '', accountId, createdAt: now
  });
  const payments = [pay(debts[0], 1_000_000, addDays(today, -10), sav.id), pay(debts[3], 800_000, addDays(today, -30))];
  const withDebts = computeBalances(accounts, [...txns, ...debtMoves(debts, payments)]);
  for (const v of withDebts.values()) if (v < 0) throw new AppError('err_generic');

  await db.transaction('rw', [...SYNC_TABLES, 'outbox'], async () => {
    for (const d of debts) await putRecord(db, 'debts', d);
    for (const p of payments) await putRecord(db, 'debtPayments', p);
    for (const a of accounts) await putRecord(db, 'accounts', a);
    for (const t of txns) await putRecord(db, 'transactions', t);
    if (imageId) await putRecord(db, 'images', { id: imageId, version: 0, updatedAt: now, deleted: 0, dataUrl: goalImg });
    for (const g of goals) await putRecord(db, 'goals', g);
    for (const e of entries) await putRecord(db, 'goalEntries', e);
    for (const b of budgets) await putRecord(db, 'budgets', b);
    for (const x of recurring) await putRecord(db, 'recurring', x);
  });
  return txns.length;
}
