#!/usr/bin/env node
// Prints the CHANGELOG.md section of one version (used as the GitHub Release notes).
//   node scripts/changelog-section.mjs 1.2.0  > notes.md
// The section starts at a heading "## [1.2.0]" and ends before the next "## [" heading.
// Release-notes rule: Persian only, one short line per change. The script exits with code 1 when the
// version has no section or the section breaks the rule, so a release (and CI) can't go out without it.
import { readFileSync } from 'node:fs';

export const MAX_LINE = 140; // characters per bullet (about one and a half lines on GitHub)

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

/** Problems with a section under the Persian-only, one-line-per-change rule ([] = fine). */
export function notesProblems(section) {
  const problems = [];
  const lines = section.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.some((l) => l.startsWith('- '))) problems.push('no "- " bullet lines');
  for (const line of lines) {
    if (!line.startsWith('- ')) { problems.push(`not a short bullet: ${line}`); continue; }
    const text = line.slice(2).replace(/`[^`]*`/g, '').replace(/\([^)]*https?:[^)]*\)/g, '');
    const persian = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
    const latin = (text.match(/[A-Za-z]/g) ?? []).length;
    if (persian === 0 || latin > persian) problems.push(`not Persian: ${line}`);
    if ([...line].length > MAX_LINE) problems.push(`longer than ${MAX_LINE} characters: ${line}`);
  }
  return problems;
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const version = process.argv[2];
  if (!version) { console.error('usage: changelog-section.mjs <version>'); process.exit(2); }
  const file = process.argv[3] ?? new URL('../CHANGELOG.md', import.meta.url);
  const section = changelogSection(readFileSync(file, 'utf8'), version);
  if (!section) { console.error(`CHANGELOG.md has no section for ${version}`); process.exit(1); }
  const problems = notesProblems(section);
  if (problems.length) {
    console.error(`CHANGELOG.md section ${version} breaks the release-notes rule (Persian only, one short "- " line per change):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  process.stdout.write(section + '\n');
}
