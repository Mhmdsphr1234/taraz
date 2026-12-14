import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain .mjs helper without type declarations
import { changelogSection, notesProblems } from '../scripts/changelog-section.mjs';

const md = `# Changelog

## [Unreleased]

## [1.2.0] - 2026-12-09
### Added
- thing A

## [1.1.1] - 2026-12-09
### Fixed
- thing B

[1.2.0]: https://github.com/x/y/releases/tag/v1.2.0
`;

describe('changelog-section (release notes)', () => {
  it('extracts exactly one version section', () => {
    expect(changelogSection(md, '1.2.0')).toBe('### Added\n- thing A');
    expect(changelogSection(md, 'v1.1.1')).toBe('### Fixed\n- thing B');
  });
  it('returns null for unknown or empty versions', () => {
    expect(changelogSection(md, '9.9.9')).toBeNull();
    expect(changelogSection(md, 'Unreleased')).toBeNull();
    expect(changelogSection(md, '1.2')).toBeNull();
  });
  it('the real CHANGELOG.md has notes for the current package version', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const real = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
    expect(changelogSection(real, pkg.version)).toBeTruthy();
  });
  it('release notes are Persian only, one short bullet per change', () => {
    expect(notesProblems('- بخش جدید «بدهی و طلب» با سررسید.\n- خروجی CSV و PDF.')).toEqual([]);
    expect(notesProblems('### English\n- New debts page')).toHaveLength(2);
    expect(notesProblems('- ' + 'خیلی '.repeat(40))).toHaveLength(1);
    expect(notesProblems('فقط یک پاراگراف بدون بولت')).not.toEqual([]);
  });
  it('every version in the real CHANGELOG.md follows the release-notes rule', () => {
    const real = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
    const versions = [...real.matchAll(/^##\s+\[(\d+\.\d+\.\d+)\]/gm)].map((m) => m[1]);
    expect(versions.length).toBeGreaterThan(0);
    for (const v of versions) expect([v, notesProblems(changelogSection(real, v) ?? '')]).toEqual([v, []]);
  });
});
