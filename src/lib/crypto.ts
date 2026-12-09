// WebCrypto helpers: AES-GCM encrypted backups with PBKDF2-SHA256 key derivation, and salted PIN hashes.
// Works in browsers (window.crypto.subtle) and Node 18+ (globalThis.crypto.subtle).

const enc = new TextEncoder();
const dec = new TextDecoder();

export const PBKDF2_ITERATIONS = 250_000;
export const PIN_ITERATIONS = 150_000;

export function toB64(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

async function pbkdf2Bits(secret: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, 256);
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const bits = await pbkdf2Bits(password, salt, iterations);
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export interface EncryptedEnvelope {
  format: 'taraz-encrypted-backup';
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  cipher: 'AES-GCM-256';
  data: string;
}

export async function encryptText(plain: string, password: string, iterations = PBKDF2_ITERATIONS): Promise<EncryptedEnvelope> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveAesKey(password, salt, iterations);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(plain));
  return { format: 'taraz-encrypted-backup', v: 1, kdf: 'PBKDF2-SHA256', iterations, salt: toB64(salt), iv: toB64(iv), cipher: 'AES-GCM-256', data: toB64(ct) };
}

export function isEncryptedEnvelope(x: unknown): x is EncryptedEnvelope {
  const o = x as EncryptedEnvelope;
  return !!o && o.format === 'taraz-encrypted-backup' && typeof o.data === 'string' && typeof o.salt === 'string' && typeof o.iv === 'string';
}

/** Throws 'bad_password' when the password is wrong or the file was tampered with (GCM auth fails). */
export async function decryptText(env: EncryptedEnvelope, password: string): Promise<string> {
  // the iteration count comes from the file: bound it so a crafted file can't freeze the app (or weaken the KDF)
  if (!Number.isInteger(env.iterations) || env.iterations < 10_000 || env.iterations > 5_000_000) throw new Error('bad_password');
  const key = await deriveAesKey(password, fromB64(env.salt), env.iterations);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(env.iv) as BufferSource }, key, fromB64(env.data) as BufferSource);
    return dec.decode(pt);
  } catch {
    throw new Error('bad_password');
  }
}

export async function hashSecret(secret: string, saltB64?: string): Promise<{ salt: string; hash: string }> {
  const salt = saltB64 ? fromB64(saltB64) : randomBytes(16);
  const bits = await pbkdf2Bits(secret, salt, PIN_ITERATIONS);
  return { salt: toB64(salt), hash: toB64(bits) };
}

export async function verifySecret(secret: string, salt: string, hash: string): Promise<boolean> {
  const h = await hashSecret(secret, salt);
  // constant-time compare
  if (h.hash.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i += 1) diff |= h.hash.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}
