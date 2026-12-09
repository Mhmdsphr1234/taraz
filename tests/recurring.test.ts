import { describe, expect, it } from 'vitest';
import { cat, freshDb } from './helpers';
import { dueDates, nextOccurrence, occurrenceId, projectDates } from '../src/lib/recurring';
import { deleteTxn, postRecurringNow, processRecurring, saveAccount, saveRecurring } from '../src/db/repo';
import { isoToJalali } from '../src/lib/jalali';
import type { Recurring } from '../src/lib/types';

const rule = (p: Partial<Recurring>): Recurring => ({
  id: 'r1', version: 0, updatedAt: 0, deleted: 0, type: 'expense', amount: 10, fromAccountId: 'A', toAccountId: '', categoryId: 'food', description: '',
  frequency: 'monthly', interval: 1, calendar: 'gregorian', startDate: '2025-01-31', endDate: '', nextDate: '2025-01-31', anchorDay: 31,
  enabled: true, mode: 'auto', remindDays: 0, lastError: '', createdAt: 0, ...p
});

describe('schedule math', () => {
  it('daily, weekly, every N days, monthly (clamped) and yearly', () => {
    expect(nextOccurrence(rule({ frequency: 'daily' }), '2025-01-31')).toBe('2025-02-01');
    expect(nextOccurrence(rule({ frequency: 'weekly', interval: 2 }), '2025-01-31')).toBe('2025-02-14');
    expect(nextOccurrence(rule({ frequency: 'custom', interval: 10 }), '2025-01-31')).toBe('2025-02-10');
    expect(dueDates(rule({}), '2025-05-01')).toEqual(['2025-01-31', '2025-02-28', '2025-03-31', '2025-04-30']);
    expect(nextOccurrence(rule({ frequency: 'yearly', anchorDay: 29 }), '2024-02-29')).toBe('2025-02-28');
  });
  it('Jalali monthly rule keeps the Jalali day (30th, clamped to Esfand)', () => {
    const r = rule({ calendar: 'jalali', anchorDay: 30, nextDate: '2025-01-19' }); // 30 Dey 1403
    const ds = dueDates(r, '2025-04-30').map((d) => isoToJalali(d));
    expect(ds.map((j) => `${j.jm}/${j.jd}`)).toEqual(['10/30', '11/30', '12/30', '1/30']);
  });
  it('respects end date and disabled rules; projects scheduled dates', () => {
    expect(dueDates(rule({ endDate: '2025-03-01' }), '2025-12-31')).toEqual(['2025-01-31', '2025-02-28']);
    expect(dueDates(rule({ enabled: false }), '2025-12-31')).toEqual([]);
    expect(projectDates(rule({}), '2025-03-01', '2025-04-30')).toEqual(['2025-03-31', '2025-04-30']);
  });
  it('deterministic occurrence ids', () => {
    expect(occurrenceId('r1', '2025-01-31')).toBe(occurrenceId('r1', '2025-01-31'));
    expect(occurrenceId('r1', '2025-01-31')).not.toBe(occurrenceId('r1', '2025-02-28'));
    expect(occurrenceId('r1', '2025-01-31')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('catch-up processing without duplicates', () => {
  it('posts missed occurrences once, even when run repeatedly or concurrently', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 1_000_000 });
    const r = await saveRecurring(db, {
      type: 'expense', amount: 1000, fromAccountId: A.id, toAccountId: '', categoryId: cat('internet'), description: 'Internet',
      frequency: 'monthly', interval: 1, calendar: 'gregorian', startDate: '2025-01-15', endDate: '', enabled: true, mode: 'auto', remindDays: 3
    });
    const first = await processRecurring(db, '2025-04-20');
    expect(first.posted).toBe(4);
    const again = await Promise.all([processRecurring(db, '2025-04-20'), processRecurring(db, '2025-04-20')]);
    expect(again.map((x) => x.posted)).toEqual([0, 0]);
    const tx = (await db.transactions.toArray()).filter((t) => t.recurringId === r.id);
    expect(tx.map((t) => t.date).sort()).toEqual(['2025-01-15', '2025-02-15', '2025-03-15', '2025-04-15']);
    expect((await db.recurring.get(r.id))!.nextDate).toBe('2025-05-15');
    // deleting a generated transaction does not make it come back
    await deleteTxn(db, tx[0].id);
    await processRecurring(db, '2025-04-20');
    expect((await db.transactions.toArray()).filter((t) => t.recurringId === r.id && !t.deleted)).toHaveLength(3);
    // even if nextDate were rolled back (e.g. a stale synced copy), existing ids prevent duplicates
    await db.recurring.update(r.id, { nextDate: '2025-02-15' });
    await processRecurring(db, '2025-04-20');
    expect((await db.transactions.toArray()).filter((t) => t.recurringId === r.id)).toHaveLength(4);
  });
  it('stops (without posting) when the balance is insufficient, and confirm-mode waits for the user', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 1500 });
    const r = await saveRecurring(db, {
      type: 'expense', amount: 1000, fromAccountId: A.id, toAccountId: '', categoryId: cat('housing'), description: 'Rent',
      frequency: 'monthly', interval: 1, calendar: 'gregorian', startDate: '2025-01-01', endDate: '', enabled: true, mode: 'auto', remindDays: 0
    });
    const res = await processRecurring(db, '2025-03-05');
    expect(res).toEqual({ posted: 1, blocked: 1 });
    const after = (await db.recurring.get(r.id))!;
    expect(after.lastError).toBe('insufficient');
    expect(after.nextDate).toBe('2025-02-01');
    const c = await saveRecurring(db, {
      type: 'income', amount: 7, fromAccountId: '', toAccountId: A.id, categoryId: cat('salary'), description: 'Pay',
      frequency: 'weekly', interval: 1, calendar: 'gregorian', startDate: '2025-01-01', endDate: '', enabled: true, mode: 'confirm', remindDays: 0
    });
    await processRecurring(db, '2025-03-05');
    expect((await db.transactions.toArray()).filter((t) => t.recurringId === c.id)).toHaveLength(0);
    expect(await postRecurringNow(db, c.id)).toBe('posted');
    expect(await postRecurringNow(db, c.id, false)).toBe('skipped');
    expect((await db.recurring.get(c.id))!.nextDate).toBe('2025-01-15');
  });
});
