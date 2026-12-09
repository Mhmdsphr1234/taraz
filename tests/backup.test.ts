import { describe, expect, it } from 'vitest';
import { cat, freshDb } from './helpers';
import { createRestorePoint, exportBackup, importBackup, maybeAutoBackup, restoreFromPoint, saveAccount, saveTxn, updateSettings, eraseAll, MAX_RESTORE_POINTS } from '../src/db/repo';
import { parseBackup } from '../src/lib/backupSchema';
import { decryptText, encryptText, hashSecret, isEncryptedEnvelope, verifySecret } from '../src/lib/crypto';
import { toCsv, parseCsv } from '../src/lib/csv';
import { buildXlsx } from '../src/lib/xlsx';
import { unzipSync, strFromU8 } from 'fflate';

describe('JSON backup and restore', () => {
  it('round-trips every record and replaces data atomically', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'ملت', openingBalance: 1000 });
    await saveTxn(db, { type: 'expense', amount: 250, fromAccountId: A.id, toAccountId: '', categoryId: cat('food'), date: '2025-03-01', description: 'نان "تازه", <b>' });
    const backup = JSON.parse(JSON.stringify(await exportBackup(db)));
    expect(parseBackup(backup).ok).toBe(true);
    const db2 = await freshDb();
    await saveAccount(db2, { name: 'will be replaced', openingBalance: 5 });
    const res = await importBackup(db2, backup);
    expect(res).toEqual({ accounts: 1, transactions: 1 });
    const again = await exportBackup(db2);
    expect(again.data.transactions).toEqual(backup.data.transactions);
    expect(again.data.accounts).toEqual(backup.data.accounts);
    expect((await db2.backups.toArray()).map((b) => b.reason)).toContain('before-import');
  });
  it('rejects invalid files without touching data', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 10 });
    const good = JSON.parse(JSON.stringify(await exportBackup(db)));
    const bad1 = structuredClone(good); bad1.data.accounts[0].openingBalance = 1.5;
    const bad2 = structuredClone(good); bad2.data.transactions.push({ ...bad2.data.accounts[0], type: 'expense' });
    const bad3 = structuredClone(good);
    bad3.data.transactions.push({ id: 'x', version: 0, updatedAt: 0, deleted: 0, type: 'expense', amount: 5, fromAccountId: 'missing', toAccountId: '', categoryId: cat('food'), description: '', note: '', tags: [], date: '2025-01-01', createdAt: 0, recurringId: '' });
    for (const b of [bad1, bad2, bad3, { hello: 1 }, null]) {
      expect(parseBackup(b).ok).toBe(false);
      await expect(importBackup(db, b)).rejects.toMatchObject({ code: 'invalid_backup' });
    }
    expect((await db.accounts.get(A.id))!.name).toBe('A');
  });
  it('imports the old finance.html prototype format', async () => {
    const legacy = { set: { cur: 'toman', lang: 'fa', name: 'سپهر' }, acc: [{ id: 'a1', name: 'ملت', type: 'card', open: 1000, color: '#fff', desc: '' }], tx: [{ id: 'x1', type: 'ex', amt: 100, date: '2025-01-02', from: 'a1', cat: 'food', desc: 'نان' }, { id: 'x2', type: 'in', amt: 50, date: '2025-01-03', to: 'a1', cat: 'salary' }] };
    const db = await freshDb();
    expect(await importBackup(db, legacy)).toEqual({ accounts: 1, transactions: 2 });
    expect((await db.transactions.get('x1'))!.categoryId).toBe(cat('food'));
  });
  it('restore points: create, restore, prune, automatic schedule', async () => {
    const db = await freshDb();
    const A = await saveAccount(db, { name: 'A', openingBalance: 10 });
    const p = (await createRestorePoint(db, 'manual'))!;
    await saveAccount(db, { ...A, name: 'changed' });
    await restoreFromPoint(db, p.id);
    expect((await db.accounts.get(A.id))!.name).toBe('A');
    await updateSettings(db, { autoBackup: 'daily', lastAutoBackup: 0 });
    expect(await maybeAutoBackup(db, Date.now())).toBe(true);
    expect(await maybeAutoBackup(db, Date.now() + 1000)).toBe(false);
    for (let i = 0; i < 20; i += 1) await createRestorePoint(db, 'manual');
    expect(await db.backups.count()).toBe(MAX_RESTORE_POINTS);
    await eraseAll(db);
    expect(await db.accounts.count()).toBe(0);
    expect((await db.backups.toArray()).some((b) => b.reason === 'before-erase')).toBe(true);
  });
});

describe('encryption (AES-GCM + PBKDF2) and PIN hashing', () => {
  it('encrypted backup round-trip; wrong password fails', async () => {
    const text = JSON.stringify({ hello: 'سلام', n: 123 });
    const env = await encryptText(text, 'correct horse', 10_000);
    expect(isEncryptedEnvelope(env)).toBe(true);
    expect(env.data).not.toContain('hello');
    expect(await decryptText(env, 'correct horse')).toBe(text);
    await expect(decryptText(env, 'wrong')).rejects.toThrow('bad_password');
    const tampered = { ...env, data: env.data.slice(0, -4) + (env.data.endsWith('AAA=') ? 'BBB=' : 'AAA=') };
    await expect(decryptText(tampered, 'correct horse')).rejects.toThrow('bad_password');
  });
  it('PIN hashes are salted and verifiable', async () => {
    const a = await hashSecret('1234');
    const b = await hashSecret('1234');
    expect(a.hash).not.toBe(b.hash);
    expect(await verifySecret('1234', a.salt, a.hash)).toBe(true);
    expect(await verifySecret('1235', a.salt, a.hash)).toBe(false);
  });
});

describe('exports', () => {
  it('CSV escapes quotes/commas/newlines, guards formulas, keeps a BOM', () => {
    const csv = toCsv([['a', 'b'], ['x,"y"', '=SUM(A1)'], ['line\nbreak', 5]]);
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(parseCsv(csv)).toEqual([['a', 'b'], ['x,"y"', "'=SUM(A1)"], ['line\nbreak', '5']]);
  });
  it('XLSX is a valid zip with workbook, sheets and escaped inline strings', () => {
    const bytes = buildXlsx([{ name: 'تراکنش‌ها', rtl: true, rows: [['تاریخ', 'مبلغ'], ['۱۴۰۴/۰۸/۲۸', 350000], ['<&>', 1]] }, { name: 'Summary', rows: [['k', 'v']] }]);
    const files = unzipSync(bytes);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/styles.xml']));
    const s1 = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(s1).toContain('rightToLeft="1"');
    expect(s1).toContain('<v>350000</v>');
    expect(s1).toContain('&lt;&amp;&gt;');
  });
});
