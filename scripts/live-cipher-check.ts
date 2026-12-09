// Live server-side checks for a sync space (run with: npx vite-node scripts/live-cipher-check.ts <phase> [url]).
//   phase "device": verify stored data is ciphertext, a wrong code can't read it, then act as a third
//                   device (Node, fake IndexedDB): join with the code, add an expense of 1,000, sync.
//   phase "delete": delete the space from the server and verify it is gone.
// The code is read from the file named by TARAZ_CODE_FILE (path printed by scripts/live-sync-check.mjs).
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
import { TarazDB } from '../src/db/db';
import { saveTxn } from '../src/db/repo';
import { decryptRecord, deriveKeys, generateCode } from '../src/lib/e2e';
import { computeBalances } from '../src/lib/ledger';
import { joinSpace, syncNow } from '../src/services/sync';

const [phase = 'device', url = 'https://taraz.lmnop.dpdns.org'] = process.argv.slice(2);
const px = process.env.HTTPS_PROXY || process.env.https_proxy;
if (px && url.startsWith('https:')) setGlobalDispatcher(new ProxyAgent(px));
const codePath = process.env.TARAZ_CODE_FILE;
if (!codePath) { console.error('set TARAZ_CODE_FILE to the code file printed by live-sync-check.mjs'); process.exit(2); }
const code = readFileSync(codePath, 'utf8').trim();
const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const keys = await deriveKeys(code);
const pullRaw = async (token: string) => (await fetch(`${url}/api/sync/pull?since=0&limit=1000`, { headers: { authorization: `Bearer ${token}` } })).text();

if (phase === 'device') {
  const raw = await pullRaw(keys.token);
  const body = JSON.parse(raw) as { changes: Array<{ table: string; id: string; data: string; version: number; deleted: number; updatedAt: number }> };
  ok(body.changes.length > 20, `server holds ${body.changes.length} records for this space`);
  ok(!/[^\x00-\x7F]/.test(raw), 'raw server data contains no Persian/non-ASCII text (names, notes are not readable)');
  ok(body.changes.every((c) => c.data.startsWith('1.') && Object.keys(c).sort().join() === 'data,deleted,id,seq,table,updatedAt,version'), 'every record = ids/versions/timestamps/flags + encrypted payload only');
  const sample = body.changes.find((c) => c.table === 'accounts')!;
  console.log('sample as stored on server:', JSON.stringify({ ...sample, data: sample.data.slice(0, 60) + '…' }));
  const plain = await decryptRecord<{ name: string; openingBalance: number }>(keys, sample.table, sample.id, sample.data);
  ok(typeof plain.name === 'string' && plain.name.length > 0, `decrypts only with the code (account "${plain.name}")`);
  const wrong = await deriveKeys(await generateCode());
  ok(JSON.parse(await pullRaw(wrong.token)).changes.length === 0, 'another code sees an empty space');
  let failed = false;
  try { await decryptRecord(wrong, sample.table, sample.id, sample.data); } catch { failed = true; }
  ok(failed, 'another code cannot decrypt this space\'s data');
  ok((await fetch(`${url}/api/sync/pull?since=0`)).status === 401, 'no token -> 401');

  // third device
  const db = new TarazDB('live-' + Date.now());
  const j = await joinSpace(db, code, (u, i) => fetch(u, i), url);
  const accs = (await db.accounts.toArray()).filter((a) => !a.deleted);
  const bal = computeBalances(accs, (await db.transactions.toArray()).filter((t) => !t.deleted));
  const total = [...bal.values()].reduce((a, b) => a + b, 0);
  ok(j.mode === 'replaced' && accs.length > 0, `third device joined (${accs.length} accounts, total ${total})`);
  const acc = accs.find((a) => (bal.get(a.id) ?? 0) > 1000)!;
  const expenseCat = (await db.categories.toArray()).find((c) => c.kind === 'expense' && !c.deleted)!;
  await saveTxn(db, { type: 'expense', amount: 1000, fromAccountId: acc.id, toAccountId: '', categoryId: expenseCat.id, date: new Date().toISOString().slice(0, 10), description: 'live sync test' });
  const r = await syncNow(db, (u, i) => fetch(u, i));
  ok(r.pushed === 1 && r.conflicts === 0, `third device pushed its new expense (${JSON.stringify(r)})`);
  console.log('EXPECTED_TOTAL', total - 1000);
}

if (phase === 'delete') {
  const del = await fetch(`${url}/api/space`, { method: 'DELETE', headers: { authorization: `Bearer ${keys.token}` } });
  ok(del.ok, 'space deleted from server');
  ok(JSON.parse(await pullRaw(keys.token)).changes.length === 0, 'nothing left on the server for this space');
}
