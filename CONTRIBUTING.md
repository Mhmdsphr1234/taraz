# Contributing to Taraz · مشارکت در تراز

Thanks for helping! Bug reports, ideas, translations, docs and code are all welcome – in Persian or English.

از کمک شما ممنونیم! گزارش اشکال، پیشنهاد، ترجمه، مستندات و کد – به فارسی یا انگلیسی – همه خوش‌آمدند.

## Before you start

- **Bugs:** search [existing issues](https://github.com/Mhmdsphr1234/taraz/issues) first, then open a
  [bug report](https://github.com/Mhmdsphr1234/taraz/issues/new?template=bug_report.yml). Never attach a backup file or
  screenshots with your real financial data – use the demo data (*Setup → Load sample data*).
- **Features:** open a [feature request](https://github.com/Mhmdsphr1234/taraz/issues/new?template=feature_request.yml)
  and describe the problem first; bigger changes should be discussed before you write code.
- **Security issues:** do **not** open an issue – see [SECURITY.md](SECURITY.md).

## Development setup

Requirements: Node.js 22.12+ and Git.

```bash
git clone https://github.com/<you>/taraz.git && cd taraz
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest
npx tsc -b           # typecheck
npm run build        # production build
```

Optional: `npx playwright install chromium` for the browser QA scripts (`npm run qa:e2e`, `qa:screens`, `qa:offline`),
and `cd server && npm install && npm run build` for the sync server.

## Project principles

These are not up for debate in a PR – please keep them intact:

1. **Offline-first.** Every feature must work with no network. Nothing may require an account or a server.
2. **No external requests.** No CDNs, remote fonts, analytics or trackers (the app is used in Iran, where many hosts are blocked).
3. **Privacy.** Synced data must stay end-to-end encrypted; the server must never see amounts, names or notes.
4. **Money is integers.** Never use floating point for amounts; balances are derived, never stored.
5. **Atomic writes.** Every multi-record change is one Dexie transaction.
6. **Persian first.** Every UI string exists in Persian and English (`src/lib/i18n.ts`); layouts must work in RTL and LTR and at 360 px width.

## Pull requests

1. Fork, create a branch from `main` (`fix/…`, `feat/…`, `docs/…`).
2. Keep PRs focused; add or update tests for logic changes (`tests/`).
3. Make sure `npx tsc -b`, `npm test` and `npm run build` pass – CI runs them on every PR.
4. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md): **Persian only, one short `- ` line per change** (it becomes the Release notes; CI checks it).
5. Fill in the PR template. Screenshots for UI changes (Persian dark + English light, mobile + desktop) help a lot.

Commit messages: short imperative summary (`Fix budget rollover at Jalali year end`), English or Persian.

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE) and that you follow the
[Code of Conduct](CODE_OF_CONDUCT.md).
