import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain .mjs helper without type declarations
import { changelogSection } from '../scripts/changelog-section.mjs';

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
});
