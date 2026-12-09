#!/usr/bin/env node
// Prints the CHANGELOG.md section of one version (used as the GitHub Release notes).
//   node scripts/changelog-section.mjs 1.2.0  > notes.md
// The section starts at a heading "## [1.2.0]" and ends before the next "## [" heading.
// Exits with code 1 when the version has no section, so a release can't go out without notes.
import { readFileSync } from 'node:fs';

export function changelogSection(markdown, version) {
  const v = String(version).replace(/^v/, '');
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = lines.findIndex((l) => new RegExp(`^##\\s+\\[?v?${esc}\\]?(\\s|$)`).test(l));
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+\[/.test(lines[i]) || /^\[[^\]]+\]:\s*https?:/.test(lines[i])) { end = i; break; }
  }
  const body = lines.slice(start + 1, end).join('\n').trim();
  return body || null;
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const version = process.argv[2];
  if (!version) { console.error('usage: changelog-section.mjs <version>'); process.exit(2); }
  const file = process.argv[3] ?? new URL('../CHANGELOG.md', import.meta.url);
  const section = changelogSection(readFileSync(file, 'utf8'), version);
  if (!section) { console.error(`CHANGELOG.md has no section for ${version}`); process.exit(1); }
  process.stdout.write(section + '\n');
}
