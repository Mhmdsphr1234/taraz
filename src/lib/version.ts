// Version helpers shared by the in-app update check, the tests and (same formula) android/app/build.gradle.

export interface Semver {
  major: number;
  minor: number;
  patch: number;
  /** pre-release tag ('' for a stable release), e.g. "beta.1" */
  pre: string;
}

/** Parses "1.2.3", "v1.2.3" or "1.2.3-beta.1". Returns null for anything else. */
export function parseSemver(v: string): Semver | null {
  const m = /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})(?:-([0-9A-Za-z.-]{1,40}))?(?:\+[0-9A-Za-z.-]{1,40})?$/.exec(String(v).trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ?? '' };
}

function comparePre(a: string, b: string): number {
  if (a === b) return 0;
  if (!a) return 1; // a stable release is newer than any pre-release of the same version
  if (!b) return -1;
  const pa = a.split('.');
  const pb = b.split('.');
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const x = pa[i];
    const y = pb[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d) return d < 0 ? -1 : 1;
    } else if (nx !== ny) {
      return nx ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/** -1 if a < b, 0 if equal, 1 if a > b. Throws on an invalid version. */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const x = parseSemver(a);
  const y = parseSemver(b);
  if (!x || !y) throw new Error('invalid version');
  for (const k of ['major', 'minor', 'patch'] as const) {
    if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1;
  }
  const p = comparePre(x.pre, y.pre);
  return p < 0 ? -1 : p > 0 ? 1 : 0;
}

/**
 * Android versionCode for an app version: major*10000 + minor*100 + patch (1.3.0 -> 10300).
 * Minor and patch must stay below 100 so the code keeps increasing with every release.
 */
export function versionCodeOf(v: string): number {
  const s = parseSemver(v);
  if (!s) throw new Error('invalid version');
  if (s.minor > 99 || s.patch > 99) throw new Error('minor/patch must be < 100 for the Android versionCode');
  return s.major * 10000 + s.minor * 100 + s.patch;
}
