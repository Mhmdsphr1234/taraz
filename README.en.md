<div align="center">

<img src="public/favicon.svg" width="112" height="112" alt="Taraz logo">

# Taraz · تراز

**Offline-first personal finance — private, free, Persian-first**

Accounts, income & expenses, budgets, recurring payments, savings goals and debts/receivables with a Jalali calendar. Your data never leaves your device unless you turn on end-to-end encrypted sync.

[![Latest release](https://img.shields.io/github/v/release/Mhmdsphr1234/taraz?color=7c6cff)](https://github.com/Mhmdsphr1234/taraz/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Mhmdsphr1234/taraz/total?color=2ee59d)](https://github.com/Mhmdsphr1234/taraz/releases)
[![CI](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml/badge.svg)](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Mhmdsphr1234/taraz/actions/workflows/codeql.yml/badge.svg)](https://github.com/Mhmdsphr1234/taraz/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/github/license/Mhmdsphr1234/taraz?color=blue)](LICENSE)
[![Platforms](https://img.shields.io/badge/platform-Android%20%7C%20Windows%20%7C%20Web-0a1020)](#-download)

[**🌐 Web app**](https://taraz.lmnop.dpdns.org) · [**⬇️ Download**](#-download) · [**فارسی**](README.md) · [**Changelog**](CHANGELOG.md)

<img src="docs/screenshots/desktop-en-light-dashboard.png" width="860" alt="Taraz dashboard (English, light theme)">

<table>
  <tr>
    <td><img src="docs/screenshots/mobile-en-light-dashboard.png" width="230" alt="Mobile dashboard"></td>
    <td><img src="docs/screenshots/mobile-en-light-accounts.png" width="230" alt="Cards tab with drag-and-drop order"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-dashboard.png" width="230" alt="Mobile dashboard, Persian dark"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-calendar.png" width="230" alt="Jalali calendar"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-en-light-debts.png" width="230" alt="Debts & receivables: totals I owe, owed to me and net"></td>
    <td><img src="docs/screenshots/mobile-en-light-debts-people.png" width="230" alt="Per-person summary of debts and receivables"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-debt-form.png" width="230" alt="New debt with person-name suggestions (Persian)"></td>
    <td><img src="docs/screenshots/desktop-en-light-debts.png" width="230" alt="Debts & receivables on desktop"></td>
  </tr>
</table>

</div>

## ✨ Features

- 💳 **Cards tab** – all cards/accounts with balances; drag-and-drop (or arrow buttons) to set the order used everywhere, a default card preselected for new expenses and income, archive. Balances are always derived from history; no operation may leave an account negative.
- 🔁 **Income, expenses, transfers** – search, filters (type, account, category, Jalali date range), Persian/Arabic/Latin digits.
- 📊 **Budgets** – weekly, monthly (Jalali month) or custom periods with near-limit and over-limit alerts, rollover.
- ⏰ **Recurring transactions** – daily/weekly/monthly/yearly/every N days, auto or confirm; idempotent catch-up after the app was closed.
- 🎯 **Savings goals** with images, target dates and progress.
- 🤝 **Debts & receivables** – record what you owe people and what people owe you (person with name autocomplete, amount, reason, date, optional due date); partial or full settlements with the remaining amount always derived and overpaying rejected; totals (I owe / owed to me / net), per-person summary, overdue highlighting, due-date reminders on the dashboard and in the calendar. Optionally link the card the money moved through: balances change, but it never counts as income or expense.
- 🗓️ **Jalali financial calendar** – day/week/month views, Saturday week start (Gregorian + Monday in English mode).
- 📈 **Reports** – cash flow, categories, balance trend, month/year comparison; **CSV**, **XLSX** and **PDF** export.
- 💾 **Backups** – Zod-validated JSON, AES-256-GCM encrypted backups, automatic restore points.
- 🔄 **Optional multi-device sync** with a sync code / QR, **end-to-end encrypted**.
- ⬆️ **In-place updates** – a new version installs over the old one and keeps all data (same Android signing key, increasing versionCode, checked in CI; Windows installer upgrades in place). Optional *Check for updates* on the About page talks only to the GitHub API.
- 🎨 Persian & English (RTL/LTR), Toman/Rial with explicit conversion, dark/light themes, PIN/password lock.

## ⬇️ Download

| Platform | File | Notes |
|---|---|---|
| 🤖 **Android** 7+ | [**Taraz.apk**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz.apk) | Sideload; works fully offline |
| 🪟 **Windows** 10/11 | [**Taraz-Setup.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Setup.exe) | Installer with Start menu & desktop shortcuts |
| 🪟 **Windows** portable | [**Taraz-Portable.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Portable.exe) | No installation |
| 🌐 **Web / PWA** | [**taraz.lmnop.dpdns.org**](https://taraz.lmnop.dpdns.org) | Open in Chrome/Edge → *Install app* |

**Updating:** install the new file over the current app (no uninstall, no backup/restore needed – data stays). The web app updates itself and shows *Reload*.
These links always point to the latest release. Every release also has versioned files (`Taraz-X.Y.Z.apk`, …) and `SHA256SUMS.txt`.
The Windows builds are not code-signed (SmartScreen: *More info → Run anyway*). Android APKs are signed with the Taraz release key
(certificate SHA-256 `B6:14:C1:7C:78:DA:AD:9C:C4:31:C2:0A:B8:4E:1C:C4:CE:2D:1F:6F:30:1B:69:6A:66:64:FD:57:62:CD:A6:8E`).

## 🔒 Privacy & security

- **Offline-first.** Everything is stored locally in IndexedDB; the app works with no network at all. No accounts, ads, analytics or trackers, and no external requests (fonts are bundled).
- **Not a bank.** Taraz never asks for card numbers, CVV2 or banking passwords.
- **Sync is off by default.** When enabled, every record is encrypted on the device with keys derived from a per-space sync code (PBKDF2 → HKDF → AES-256-GCM + HMAC). The server stores only ids, versions, timestamps, tombstone flags and ciphertext; the code itself is never sent. See [docs/SYNC.md](docs/SYNC.md).
- **Hardened delivery.** Strict CSP and security headers on the web app, sandboxed Electron renderer with a deny-by-default permission handler, Android data excluded from cloud backup, CodeQL + Dependabot on the repository. Report vulnerabilities privately: [SECURITY.md](SECURITY.md).

## 🧱 Tech stack

| Area | Stack |
|---|---|
| App | React 18, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), Zod, hand-drawn SVG charts, vite-plugin-pwa |
| Android | Capacitor 8 (`android/`, app id `ir.taraz.app`, minSdk 24) |
| Windows | Electron (`electron/`, `app://` scheme, NSIS installer + portable via electron-builder) |
| Sync | Protocol v2 (`server/src/core.ts`) on Cloudflare Workers + SQLite Durable Objects, or self-hosted Node 22 + `node:sqlite` |
| Quality | Vitest, Playwright QA scripts, GitHub Actions CI, CodeQL |

## 🛠️ Build from source

Requires Node.js 22.12+.

```bash
git clone https://github.com/Mhmdsphr1234/taraz.git && cd taraz
npm install
npm run dev                         # http://localhost:5173
npm test                            # unit & integration tests
npm run build && npm run preview    # production PWA on http://localhost:4173
```

| Target | Command | Needs |
|---|---|---|
| Native web bundle | `npm run build:native` | – (no service worker; output `dist-native/`) |
| Android APK | `npm run android:apk` | JDK 21 + Android SDK (signed only with the release key + `TARAZ_KEYSTORE_PASSWORD`) |
| Windows EXE | `npm run win:exe` | Windows |
| Browser QA | `npm run qa:e2e`, `qa:screens`, `qa:offline` | `npx playwright install chromium` |

### Key design points

- Money is stored as integers in one currency (Toman or Rial); conversion is an explicit, confirmed ×10 / ÷10, blocked when inexact or overflowing.
- Balances are derived (`opening balance + ledger effects`), never stored. Transfers are never income/expense. Every multi-record write is a single Dexie transaction.
- Recurring items create transactions with deterministic UUIDs per (rule, date), so catch-up is idempotent.
- The PIN/password lock hides the UI; it does not encrypt the local database.
- Schema and migrations: [docs/DATABASE.md](docs/DATABASE.md).

### Releasing

1. Bump `version` in `package.json` (the Android versionCode and the Windows app version follow it).
2. Add a `## [X.Y.Z] - YYYY-MM-DD` section to [CHANGELOG.md](CHANGELOG.md) – it becomes the GitHub Release notes.
3. Commit, `git tag vX.Y.Z`, `git push origin main --tags`. The *Release* workflow tests, builds the signed APK and the EXEs, verifies the signing certificate and publishes the release.

## 🖥️ Self-hosting the sync server

```bash
cd server && npm install && npm run build
npm start     # :8787, SQLite in server/data/, E2E protocol v2, many sync spaces, no shared token
```

| Env | Default | Meaning |
|---|---|---|
| `PORT` | `8787` | Port |
| `TARAZ_DB` | `./data/taraz-sync.db` | SQLite file |
| `TARAZ_CORS` | – | Extra allowed browser origins, comma separated (the official apps are always allowed) |
| `TARAZ_STATIC` | – | Path to `dist/` to serve the web app from the same server |

Put it behind HTTPS when exposed to the internet (a page served over `https://` cannot call an `http://` server).
The public instance runs on Cloudflare – see [docs/DEPLOY.md](docs/DEPLOY.md).

## 🤝 Contributing

Issues and pull requests are welcome – please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
Security issues: please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## 📄 License

[MIT](LICENSE) © 2026 Mhmdsphr1234
