<div align="center">

<img src="public/favicon.svg" width="96" height="96" alt="Taraz logo">

# Taraz · تراز

**Offline-first personal finance: private, free, Persian-first**

[![Latest release](https://img.shields.io/github/v/release/Mhmdsphr1234/taraz?color=7c6cff)](https://github.com/Mhmdsphr1234/taraz/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Mhmdsphr1234/taraz/total?color=2ee59d)](https://github.com/Mhmdsphr1234/taraz/releases)
[![CI](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml/badge.svg)](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/Mhmdsphr1234/taraz?color=blue)](LICENSE)

[**⬇️ Download**](#-download) · [**🌐 Web app**](https://taraz.lmnop.dpdns.org) · [**فارسی**](README.md)

<img src="docs/screenshots/desktop-en-light-dashboard.png" width="820" alt="Taraz dashboard (English, light theme)">

<table>
  <tr>
    <td><img src="docs/screenshots/mobile-en-light-dashboard.png" width="200" alt="Dashboard"></td>
    <td><img src="docs/screenshots/mobile-en-light-accounts.png" width="200" alt="Cards"></td>
    <td><img src="docs/screenshots/mobile-en-light-debts.png" width="200" alt="Debts & receivables"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-calendar.png" width="200" alt="Jalali calendar"></td>
  </tr>
</table>

</div>

## ✨ Features

- 💳 Cards and accounts with derived balances and your own order
- 🔁 Income, expenses and transfers with search and filters
- 📊 Weekly, monthly or custom budgets with alerts
- ⏰ Recurring transactions (installments, rent, salary)
- 🎯 Savings goals with progress
- 🤝 Debts & receivables with partial settlements and due-date reminders
- 🗓️ Jalali calendar and reports with CSV, XLSX and PDF export
- 💾 Encrypted backups and optional end-to-end encrypted sync
- 🎨 Persian & English, Toman/Rial, dark/light themes, PIN lock

## ⬇️ Download

| Platform | Download |
|---|---|
| 🤖 Android 7+ | [**Taraz.apk**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz.apk) |
| 🪟 Windows 10/11 (installer) | [**Taraz-Setup.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Setup.exe) |
| 🪟 Windows (portable) | [**Taraz-Portable.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Portable.exe) |
| 🌐 Web / PWA | [**taraz.lmnop.dpdns.org**](https://taraz.lmnop.dpdns.org) |

Install updates over the current app; your data stays. Windows builds are not code-signed (SmartScreen: *More info → Run anyway*).
Android certificate SHA-256: `B6:14:C1:7C:78:DA:AD:9C:C4:31:C2:0A:B8:4E:1C:C4:CE:2D:1F:6F:30:1B:69:6A:66:64:FD:57:62:CD:A6:8E`.

## 🔒 Privacy

- Works with no network; data stays in IndexedDB on your device.
- No accounts, ads, analytics, trackers or CDNs; never asks for banking details.
- Sync is off by default and end-to-end encrypted when enabled ([docs/SYNC.md](docs/SYNC.md)).

<details>
<summary><b>🛠️ Build from source</b></summary>

Requires Node.js 22.12+.

```bash
git clone https://github.com/Mhmdsphr1234/taraz.git && cd taraz
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # PWA in dist/
```

| Target | Command | Needs |
|---|---|---|
| Android APK | `npm run android:apk` | JDK 21 + Android SDK, release key |
| Windows EXE | `npm run win:exe` | Windows |
| Browser QA | `npm run qa:e2e`, `qa:screens`, `qa:offline` | `npx playwright install chromium` |

Design notes and schema: [docs/DATABASE.md](docs/DATABASE.md).
</details>

<details>
<summary><b>🚀 Releasing</b></summary>

1. Bump `version` in `package.json` (Android versionCode and the Windows version follow it).
2. Add a `## [X.Y.Z] - YYYY-MM-DD` section to [CHANGELOG.md](CHANGELOG.md): **Persian only, one short `- ` line per change**. It becomes the GitHub Release notes; CI and the release fail if it is missing or breaks the rule.
3. Commit, `git tag vX.Y.Z`, `git push origin main --tags`. The *Release* workflow builds, verifies the signing certificate and publishes.
</details>

<details>
<summary><b>🖥️ Self-hosting the sync server</b></summary>

```bash
cd server && npm install && npm run build
npm start     # :8787, SQLite in server/data/
```

Env: `PORT` (8787), `TARAZ_DB` (SQLite file), `TARAZ_CORS` (extra origins), `TARAZ_STATIC` (serve `dist/`). Use HTTPS on the internet. See [docs/DEPLOY.md](docs/DEPLOY.md).
</details>

<details>
<summary><b>🧱 Tech stack</b></summary>

React 18, TypeScript, Vite, Tailwind CSS, Dexie, Zod, vite-plugin-pwa · Capacitor 8 (Android) · Electron (Windows) · Cloudflare Workers + Durable Objects or Node 22 + `node:sqlite` (sync) · Vitest, Playwright, GitHub Actions, CodeQL
</details>

Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · Security: [SECURITY.md](SECURITY.md) · License: [MIT](LICENSE) © 2026 Mhmdsphr1234
