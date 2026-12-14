// In-app update check. Privacy: contacts ONLY the public GitHub API, only when the user taps
// "Check for updates" (or once a day if they turned that on), sends no identifiers and no data.
// Installing is done by the user: the stable download link opens in the external browser.
import { compareSemver, parseSemver } from '../lib/version';
import { isCapacitor, isElectron } from './native';

export const REPO = 'Mhmdsphr1234/taraz';
export const LATEST_API = `https://api.github.com/repos/${REPO}/releases/latest`;
export const DOWNLOAD_BASE = `https://github.com/${REPO}/releases/latest/download/`;
export const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;

export type Platform = 'android' | 'windows' | 'web';

export interface UpdateInfo {
  latest: string; // e.g. "1.3.0"
  newer: boolean;
  notes: string; // plain text, length-limited
  url: string; // release page
  publishedAt: string;
}

export function currentPlatform(): Platform {
  if (isCapacitor()) return 'android';
  if (isElectron()) return 'windows';
  return 'web';
}

/** True inside the portable Windows exe (main.cjs adds ?portable=1 to the start URL). */
export function isPortable(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('portable') === '1';
  } catch {
    return false;
  }
}

/** Stable, version-less asset links (always the newest release). */
export function downloadUrls(p: Platform): Array<{ kind: 'apk' | 'setup' | 'portable'; url: string }> {
  if (p === 'android') return [{ kind: 'apk', url: DOWNLOAD_BASE + 'Taraz.apk' }];
  if (p === 'windows') return [
    { kind: 'setup', url: DOWNLOAD_BASE + 'Taraz-Setup.exe' },
    { kind: 'portable', url: DOWNLOAD_BASE + 'Taraz-Portable.exe' }
  ];
  return [];
}

/** Markdown release notes → short plain text (never rendered as HTML). */
export function notesToText(md: string, max = 4000): string {
  const text = String(md ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n---\n')[0] // drop the download footer the release workflow appends
    .replace(/```[\s\S]*?```/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]{0,200}>/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > max ? text.slice(0, max).trimEnd() + '…' : text;
}

/** Notes up to 1.4.0 had "### فارسی" and "### English" parts; keep the one for the UI language (newer notes are Persian only and are returned as-is). */
export function notesForLang(md: string, lang: 'fa' | 'en'): string {
  const text = String(md ?? '').replace(/\r\n?/g, '\n');
  const parts = text.split(/^###\s+(فارسی|English)\s*$/m);
  if (parts.length < 3) return text;
  const want = lang === 'fa' ? 'فارسی' : 'English';
  for (let i = 1; i < parts.length; i += 2) if (parts[i] === want) return parts[i + 1];
  return text;
}

/** Parse a GitHub "latest release" API response. Throws on anything unexpected. */
export function parseRelease(json: unknown, current: string, lang: 'fa' | 'en' = 'fa'): UpdateInfo {
  const r = json as { tag_name?: unknown; body?: unknown; html_url?: unknown; published_at?: unknown; draft?: unknown; prerelease?: unknown };
  if (!r || typeof r !== 'object' || typeof r.tag_name !== 'string') throw new Error('bad response');
  const s = parseSemver(r.tag_name);
  if (!s || s.pre || r.draft || r.prerelease) throw new Error('not a stable release');
  const latest = `${s.major}.${s.minor}.${s.patch}`;
  const url = typeof r.html_url === 'string' && r.html_url.startsWith(`https://github.com/${REPO}/`) ? r.html_url : RELEASES_PAGE;
  return {
    latest,
    newer: compareSemver(latest, current) > 0,
    notes: notesToText(notesForLang(typeof r.body === 'string' ? r.body : '', lang)),
    url,
    publishedAt: typeof r.published_at === 'string' ? r.published_at.slice(0, 10) : ''
  };
}

export async function checkForUpdate(current: string, lang: 'fa' | 'en' = 'fa', fetcher: typeof fetch = fetch): Promise<UpdateInfo> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetcher(LATEST_API, {
      headers: { Accept: 'application/vnd.github+json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error('http ' + res.status);
    return parseRelease(await res.json(), current, lang);
  } finally {
    clearTimeout(timer);
  }
}

export const DAY_MS = 86_400_000;
/** Whether the optional daily check should run now. */
export function dailyCheckDue(enabled: boolean, last: number, now = Date.now()): boolean {
  return enabled && (now - last >= DAY_MS || last > now);
}

/** Web: ask the service worker to look for a new version (the "Reload" prompt appears when one is ready). */
export async function checkWebUpdate(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) return false;
    await reg.update();
    return !!reg.waiting || !!reg.installing;
  } catch {
    return false;
  }
}
