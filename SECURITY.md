# Security Policy · سیاست امنیتی

## Supported versions · نسخه‌های پشتیبانی‌شده

| Version | Supported |
|---|---|
| 1.2.x (latest) | ✅ security fixes |
| 1.1.1 | ⚠️ upgrade recommended |
| 1.0.0 – 1.1.0 | ❌ (old Android signing key – install 1.1.1+ once) |

Security fixes are released as a new patch version for the latest minor release. The web app at
<https://taraz.lmnop.dpdns.org> always runs the latest version.

## Reporting a vulnerability · گزارش آسیب‌پذیری

**Please do not open a public issue for security problems.**

1. Use GitHub's private reporting: **[Report a vulnerability](https://github.com/Mhmdsphr1234/taraz/security/advisories/new)**
   (repository → *Security* tab → *Report a vulnerability*).
2. Include what is affected (Android, Windows, web app, sync server, self-hosted server), the version, steps to reproduce
   and the impact you expect. A proof of concept helps a lot.

What to expect:

- an acknowledgement within **3 days**,
- an assessment and a fix plan within **14 days** for confirmed issues,
- a coordinated release and a GitHub Security Advisory crediting you (unless you prefer to stay anonymous).

لطفاً مشکلات امنیتی را به‌صورت عمومی (Issue) گزارش نکنید. از دکمه
**[Report a vulnerability](https://github.com/Mhmdsphr1234/taraz/security/advisories/new)** در تب *Security* استفاده کنید
تا گزارش فقط برای نگه‌دارنده پروژه قابل مشاهده باشد. معمولاً ظرف ۳ روز پاسخ داده می‌شود.

## Scope · محدوده

In scope:

- the app code in this repository (web/PWA, Android, Windows),
- the sync protocol and server (`server/`, `worker/`) and the public instance at `taraz.lmnop.dpdns.org`,
- the release pipeline (`.github/workflows/`) and signing setup.

Out of scope: denial of service by volume against the public instance, issues that need a rooted/compromised device or
physical access to an unlocked device, social engineering, and reports from automated scanners without a demonstrated impact.

## Security model (summary) · مدل امنیتی

- Data is stored only on the device (IndexedDB). The optional PIN lock hides the UI but does not encrypt the local database.
- Sync is opt-in and end-to-end encrypted: keys are derived from the sync code on the device (PBKDF2 → HKDF → AES-256-GCM, HMAC);
  the server sees only ids, versions, timestamps and ciphertext. Anyone who has the sync code can read and change the synced data.
- Encrypted backups use AES-256-GCM with a PBKDF2-SHA256 key (250,000 iterations).
- Android release APKs are signed with one long-lived key (certificate SHA-256 `B6:14:C1:7C:…:CD:A6:8E`); the keystore exists in the
  repository only encrypted and is decrypted in CI with repository secrets. Windows builds are currently not code-signed.

Details: [docs/SYNC.md](docs/SYNC.md).
