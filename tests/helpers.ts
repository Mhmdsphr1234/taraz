import 'fake-indexeddb/auto';
import { TarazDB } from '../src/db/db';
import { completeSetup } from '../src/db/repo';
import { defaultCategoryId } from '../src/lib/backupSchema';
import type { Account, Category, Txn } from '../src/lib/types';

let n = 0;
export async function freshDb(currency: 'toman' | 'rial' = 'toman', lang: 'fa' | 'en' = 'fa') {
  n += 1;
  const db = new TarazDB(`test-${n}-${Math.random()}`);
  await completeSetup(db, { lang, currency, userName: 'Tester' });
  return db;
}

export const cat = (key: string) => defaultCategoryId(key);

export function acc(id: string, openingBalance = 0, extra: Partial<Account> = {}): Account {
  return { id, version: 0, updatedAt: 0, deleted: 0, name: id, type: 'bank', openingBalance, description: '', color: '#fff', icon: '', createdAt: '2025-01-01', archived: 0, ...extra };
}

let t = 0;
export function txn(p: Partial<Txn> & Pick<Txn, 'type' | 'amount'>): Txn {
  t += 1;
  return { id: 't' + t, version: 0, updatedAt: 0, deleted: 0, fromAccountId: '', toAccountId: '', categoryId: '', description: '', note: '', tags: [], date: '2025-03-01', createdAt: t, recurringId: '', ...p };
}

export function category(id: string, kind: 'income' | 'expense'): Category {
  return { id, version: 0, updatedAt: 0, deleted: 0, kind, key: id, name: id, color: '', icon: '', isDefault: 1, order: 0 };
}
