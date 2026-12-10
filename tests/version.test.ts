import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compareSemver, parseSemver, versionCodeOf } from '../src/lib/version';
import { dailyCheckDue, downloadUrls, notesToText, parseRelease, checkForUpdate, LATEST_API } from '../src/services/updates';

const root = JSON.parse(readFileSync('package.json', 'utf8'));

describe('semver', () => {
  it('parses and compares', () => {
    expect(parseSemver('v1.2.3')).toEqual({ major: 1, minor: 2, patch: 3, pre: '' });
    expect(parseSemver('1.2')).toBeNull();
    expect(parseSemver('1.2.3; rm -rf')).toBeNull();
    expect(compareSemver('1.3.0', '1.2.0')).toBe(1);
    expect(compareSemver('1.2.0', '1.2.0')).toBe(0);
    expect(compareSemver('1.2.10', '1.2.9')).toBe(1);
    expect(compareSemver('1.10.0', '1.9.9')).toBe(1);
    expect(compareSemver('2.0.0', '1.99.99')).toBe(1);
    expect(compareSemver('1.3.0-beta.2', '1.3.0')).toBe(-1);
    expect(compareSemver('1.3.0-beta.10', '1.3.0-beta.2')).toBe(1);
    expect(compareSemver('1.3.0-alpha', '1.3.0-beta')).toBe(-1);
    expect(compareSemver('v1.1.1', '1.2.0')).toBe(-1);
    expect(() => compareSemver('x', '1.0.0')).toThrow();
  });
});

describe('Android versionCode (updates install over the old app only if it increases)', () => {
  it('major*10000 + minor*100 + patch, strictly increasing across our releases', () => {
    expect(versionCodeOf('1.1.1')).toBe(10101); // read from the published Taraz-1.1.1.apk
    expect(versionCodeOf('1.2.0')).toBe(10200); // read from the published Taraz-1.2.0.apk
    expect(versionCodeOf('1.3.0')).toBe(10300);
    const seq = ['1.0.0', '1.1.0', '1.1.1', '1.2.0', '1.3.0', '1.3.1', '1.10.0', '2.0.0'];
    for (let i = 1; i < seq.length; i += 1) expect(versionCodeOf(seq[i])).toBeGreaterThan(versionCodeOf(seq[i - 1]));
    expect(() => versionCodeOf('1.100.0')).toThrow();
    expect(versionCodeOf(root.version)).toBeGreaterThan(10200);
  });
  it('build.gradle derives versionCode/versionName from package.json with the same formula', () => {
    const g = readFileSync('android/app/build.gradle', 'utf8');
    expect(g).toContain("rootProject.file('../package.json')");
    expect(g).toMatch(/vParts\[0\] \* 10000 \+ vParts\[1\] \* 100 \+ vParts\[2\]/);
    expect(g).toMatch(/versionCode tarazVersionCode/);
    expect(g).toMatch(/versionName tarazVersion/);
    expect(g).toMatch(/applicationId "ir\.taraz\.app"/);
  });
});

describe('in-place updates: identity that must never change', () => {
  it('Windows installer upgrades in place and keeps user data', () => {
    const e = JSON.parse(readFileSync('electron/package.json', 'utf8'));
    expect(e.build.appId).toBe('ir.taraz.app');
    expect(e.build.productName).toBe('تراز');
    expect(e.build.nsis.perMachine).toBe(false);
    expect(e.build.nsis.deleteAppDataOnUninstall).toBe(false);
    expect(e.build.nsis.oneClick).toBe(false);
    const main = readFileSync('electron/main.cjs', 'utf8');
    expect(main).toContain("app.setPath('userData', path.join(app.getPath('appData'), 'Taraz'))");
    expect(main).toContain("app://taraz/index.html");
    expect(main).toContain("scheme: 'app'");
  });
  it('Android WebView origin stays https://localhost (IndexedDB lives under that origin)', () => {
    const c = JSON.parse(readFileSync('capacitor.config.json', 'utf8'));
    expect(c.appId).toBe('ir.taraz.app');
    expect(c.server.androidScheme).toBe('https');
    expect(c.server.hostname ?? 'localhost').toBe('localhost');
  });
  it('release workflow refuses an APK with another certificate or a versionCode that does not increase', () => {
    const w = readFileSync('.github/workflows/release.yml', 'utf8');
    expect(w).toContain('b614c17c78daad9cc431c20ab84e1cc4ce2d1f6f301b696a6664fd5762cda68e');
    expect(w).toMatch(/previous release/i);
    expect(w).toMatch(/versionCode/);
  });
});

describe('update check', () => {
  const release = {
    tag_name: 'v1.3.0', draft: false, prerelease: false, html_url: 'https://github.com/Mhmdsphr1234/taraz/releases/tag/v1.3.0',
    published_at: '2026-12-10T08:00:00Z',
    body: '## تغییرات\n\n- **تب کارت‌ها** [link](https://x)\n- <img src=x onerror=alert(1)>ok\n\n---\n\n**دانلود / Download:** ...'
  };
  it('parses the GitHub response, compares versions and keeps notes as plain text', () => {
    const r = parseRelease(release, '1.2.0');
    expect(r).toMatchObject({ latest: '1.3.0', newer: true, publishedAt: '2026-12-10' });
    expect(r.notes).toBe('تغییرات\n\n• تب کارت‌ها link\n• ok');
    expect(parseRelease(release, '1.3.0').newer).toBe(false);
    expect(parseRelease(release, '1.4.0').newer).toBe(false);
    expect(parseRelease({ ...release, html_url: 'https://evil.example/' }, '1.2.0').url).toBe('https://github.com/Mhmdsphr1234/taraz/releases/latest');
    expect(() => parseRelease({ ...release, prerelease: true }, '1.2.0')).toThrow();
    expect(() => parseRelease({ tag_name: 'latest' }, '1.2.0')).toThrow();
    expect(() => parseRelease(null, '1.2.0')).toThrow();
    expect(notesToText('x'.repeat(5000)).length).toBeLessThanOrEqual(4001);
    const both = { ...release, body: '### فارسی\n\n- مورد\n\n### English\n\n- item\n\n---\n\nDownload' };
    expect(parseRelease(both, '1.2.0', 'fa').notes).toBe('• مورد');
    expect(parseRelease(both, '1.2.0', 'en').notes).toBe('• item');
  });
  it('stable version-less download links per platform', () => {
    expect(downloadUrls('android')).toEqual([{ kind: 'apk', url: 'https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz.apk' }]);
    expect(downloadUrls('windows').map((d) => d.url)).toEqual([
      'https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Setup.exe',
      'https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Portable.exe'
    ]);
    expect(downloadUrls('web')).toEqual([]);
  });
  it('only calls the GitHub API, without credentials or referrer', async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      return new Response(JSON.stringify(release), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await checkForUpdate('1.2.0', 'fa', fake);
    expect(r.newer).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(LATEST_API);
    expect(LATEST_API).toBe('https://api.github.com/repos/Mhmdsphr1234/taraz/releases/latest');
    expect(calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    const failing = (async () => new Response('x', { status: 403 })) as unknown as typeof fetch;
    await expect(checkForUpdate('1.2.0', 'en', failing)).rejects.toThrow();
  });
  it('daily check is off unless enabled, then at most once per day', () => {
    const now = 10 * 86_400_000;
    expect(dailyCheckDue(false, 0, now)).toBe(false);
    expect(dailyCheckDue(true, 0, now)).toBe(true);
    expect(dailyCheckDue(true, now - 3_600_000, now)).toBe(false);
    expect(dailyCheckDue(true, now - 86_400_000, now)).toBe(true);
    expect(dailyCheckDue(true, now + 999, now)).toBe(true); // clock moved backwards
  });
});
