// End-to-end encryption for sync (protocol v2).
//
// Sync code: 120 random bits + 20-bit checksum, written as 28 Crockford base32 characters in 7 groups
// (e.g. "7KQ2-MX9D-…"). Everything is derived from the code on the device:
//   master  = PBKDF2-SHA256(code, "taraz-sync-v2", 100 000 iterations)
//   token   = HKDF(master, "auth")  -> sent as Bearer token; the server stores only SHA-256(token) = space id
//   encKey  = HKDF(master, "enc")   -> AES-256-GCM, never leaves the device
//   macKey  = HKDF(master, "mac")   -> HMAC-SHA256 content hash (lets the server spot identical copies without reading them)
// The server never sees the code, the encryption key, or any plaintext.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32 (no I, L, O, U)
const SALT = 'taraz-sync-v2';
const ITER = 100_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

function b32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

async function sha256(data: Uint8Array | string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', (typeof data === 'string' ? enc.encode(data) : data) as BufferSource));
}

function toB64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i);
  return u;
}
const b64url = (u: Uint8Array) => toB64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (u: Uint8Array) => [...u].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Uppercase, drop separators, map look-alikes (O→0, I/L→1). */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function formatCode(code: string): string {
  return (normalizeCode(code).match(/.{1,4}/g) ?? []).join('-');
}

async function checksum(body: string): Promise<string> {
  return b32(await sha256('taraz-code|' + body)).slice(0, 4);
}

/** A new random sync code (formatted). */
export async function generateCode(): Promise<string> {
  const body = b32(crypto.getRandomValues(new Uint8Array(15))); // 120 bits -> 24 chars
  return formatCode(body + (await checksum(body)));
}

/** True when the code has the right length and checksum (catches typos before joining an empty space). */
export async function isValidCode(input: string): Promise<boolean> {
  const c = normalizeCode(input);
  if (c.length !== 28 || /[^0-9A-HJKMNP-TV-Z]/.test(c)) return false;
  return (await checksum(c.slice(0, 24))) === c.slice(24);
}

/** Extract a code from a scanned QR / pasted link ("…#join=CODE") or plain text. */
export function codeFromText(text: string): string {
  const m = /[#?&]join=([0-9A-Za-z-]+)/.exec(text);
  return formatCode(m ? m[1] : text);
}

export interface SpaceKeys {
  token: string;
  spaceId: string;
  encKey: CryptoKey;
  macKey: CryptoKey;
}

const cache = new Map<string, Promise<SpaceKeys>>();

export function deriveKeys(code: string): Promise<SpaceKeys> {
  const c = normalizeCode(code);
  let p = cache.get(c);
  if (!p) {
    p = derive(c);
    cache.set(c, p);
    p.catch(() => cache.delete(c));
  }
  return p;
}

async function derive(c: string): Promise<SpaceKeys> {
  const pw = await crypto.subtle.importKey('raw', enc.encode(c), 'PBKDF2', false, ['deriveBits']);
  const master = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SALT), iterations: ITER }, pw, 256);
  const hk = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const info = (s: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('taraz/' + s) });
  const tokenBits = new Uint8Array(await crypto.subtle.deriveBits(info('auth'), hk, 256));
  const token = b64url(tokenBits);
  const encKey = await crypto.subtle.deriveKey(info('enc'), hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const macKey = await crypto.subtle.deriveKey(info('mac'), hk, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
  return { token, spaceId: hex(await sha256(token)), encKey, macKey };
}

const aad = (table: string, id: string) => enc.encode(`taraz2|${table}|${id}`);

/** Encrypt one record. Output: "1." + base64(iv ‖ ciphertext). Bound to table+id (AAD) so payloads can't be swapped. */
export async function encryptRecord(keys: SpaceKeys, table: string, id: string, record: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(table, id) }, keys.encKey, enc.encode(JSON.stringify(record))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return '1.' + toB64(out);
}

export async function decryptRecord<T = Record<string, unknown>>(keys: SpaceKeys, table: string, id: string, data: string): Promise<T> {
  if (!data.startsWith('1.')) throw new Error('decrypt_failed');
  const raw = fromB64(data.slice(2));
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) as BufferSource, additionalData: aad(table, id) as BufferSource }, keys.encKey, raw.subarray(12) as BufferSource);
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    throw new Error('decrypt_failed');
  }
}

/** Stable JSON of a record without sync bookkeeping, for "same content" detection. */
export function contentKey(rec: Record<string, unknown>): string {
  const strip = { ...rec };
  delete strip.version;
  delete strip.updatedAt;
  const sort = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v;
  return JSON.stringify(sort(strip));
}

/** Keyed content hash: equal for identical content, meaningless to the server. */
export async function contentHash(keys: SpaceKeys, table: string, rec: Record<string, unknown>): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', keys.macKey, enc.encode(table + '|' + contentKey(rec))));
  return b64url(sig).slice(0, 32);
}
