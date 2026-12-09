# Changelog · تاریخچه تغییرات

All notable changes to Taraz are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Each release section is used as-is for the GitHub Release notes.

همه تغییرات مهم تراز در این فایل ثبت می‌شود. متن هر نسخه عیناً به‌عنوان یادداشت انتشار (Release) در گیت‌هاب استفاده می‌شود.

## [Unreleased]

### Fixed · رفع اشکال
- Sync server answers `503` with a clear message («سرور همگام‌سازی موقتاً در دسترس نیست…») instead of a Cloudflare error page when its storage quota is exhausted; data stays safe on the device.
- Self-hosted server reads static files without a check-then-read race; route parameters can no longer target prototype keys; QA script keeps the sync code in a private temp folder (CodeQL findings).
- Compatible with TypeScript 5.9; removed unsupported Permissions-Policy features (console warnings).
- Windows build tooling uses patched `tar` 8 (clears the high-severity Dependabot alerts in `electron/`).

## [1.2.0] - 2026-12-09

### فارسی

**امنیت**
- سایت تراز حالا سربرگ‌های امنیتی کامل می‌فرستد: سیاست محتوای سخت‌گیرانه (CSP، بدون اسکریپت درون‌خطی)، HSTS، جلوگیری از قرار گرفتن سایت در قاب (clickjacking) و محدودیت دسترسی به دوربین/میکروفون/موقعیت.
- سرور همگام‌سازی فقط به آدرس‌های دقیق برنامه‌های رسمی اجازه دسترسی مرورگر (CORS) می‌دهد، نوع درخواست را بررسی می‌کند، پیام‌های خطای داخلی را نشان نمی‌دهد و برای هر IP محدودیت تعداد درخواست دارد.
- رفع یک نقص در سرور شخصی: در شرایط خاص امکان خواندن فایل از پوشه‌ای کنار پوشه برنامه وجود داشت.
- داده‌هایی که از همگام‌سازی می‌رسند قبل از ذخیره بررسی ساختاری می‌شوند؛ فایل‌های پشتیبان بیش از ۶۰ مگابایت و فایل‌های رمزدار دست‌کاری‌شده (با تعداد تکرار غیرعادی) رد می‌شوند.
- کد QR همگام‌سازی به‌صورت تصویر نمایش داده می‌شود (بدون تزریق HTML).
- نسخه ویندوز: فقط دوربین (برای اسکن QR)، کپی و ذخیره‌سازی ماندگار مجاز است؛ باز شدن پنجره یا صفحه بیرونی و webview مسدود است.
- نسخه اندروید: داده‌های مالی دیگر در پشتیبان ابری گوگل ذخیره نمی‌شوند (انتقال مستقیم به گوشی جدید همچنان کار می‌کند)؛ اتصال رمزنشده فقط برای سرور شخصی در شبکه خانگی مجاز است و سرور رسمی فقط با HTTPS.
- به‌روزرسانی کتابخانه‌ها (از جمله Zod 4) و رفع هشدارهای امنیتی npm.

**مخزن و انتشار**
- تاریخچه مخزن پاک‌سازی شد تا هیچ نسخه‌ای از کلید امضای قدیمی در دسترس نباشد.
- بررسی خودکار کد در هر تغییر (تست، TypeScript، ساخت)، تحلیل امنیتی CodeQL، Dependabot و بررسی وابستگی‌ها.
- متن هر Release از همین فایل CHANGELOG ساخته می‌شود؛ فایل‌های بدون شماره نسخه (`Taraz.apk`، `Taraz-Setup.exe`، `Taraz-Portable.exe`) و `SHA256SUMS.txt` هم منتشر می‌شوند تا لینک دانلود همیشه ثابت بماند.
- امضای APK در CI با اثرانگشت کلید رسمی تراز تطبیق داده می‌شود.
- README جدید فارسی و انگلیسی، راهنمای کامل، مجوز MIT، راهنمای مشارکت، آیین‌نامه رفتاری و سیاست امنیتی.

**رفع اشکال**
- شماره نسخه در صفحه «درباره برنامه» حالا همیشه با نسخه واقعی یکی است.

### English

**Security**
- The web app is served with strict security headers: Content-Security-Policy (no inline scripts, `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP.
- Sync API: exact-origin CORS on the public server, JSON content-type enforcement, generic error messages, per-IP rate limit on the Node server too, security headers on every response.
- Fixed a path-prefix traversal in the self-hosted server's static file handler (a sibling folder such as `dist-old` could be read).
- Decrypted sync records are schema-validated before they are stored; imports are capped at 60 MB; encrypted backups with an out-of-range PBKDF2 iteration count are rejected.
- The sync QR code is rendered as an image instead of injected markup (no `dangerouslySetInnerHTML` left).
- Electron: permission handler allows only camera (QR scan), clipboard write and persistent storage for the bundled app; webviews, foreign navigation, redirects and new windows are blocked.
- Android: financial data is excluded from Google cloud backup (device-to-device transfer still works); network security config keeps the official server HTTPS-only and allows cleartext only for self-hosted LAN servers.
- Dependency updates (Zod 4, Vitest 5, patched `tar`) – no high/critical advisories in shipped dependencies.

**Repository & releases**
- Repository history was rebuilt so no copy of the retired signing key is reachable.
- CI on every push/PR (typecheck, tests, builds, npm audit, dependency review), CodeQL, Dependabot, SHA-pinned Actions, least-privilege tokens, release workflow restricted to the owner's tags.
- Release notes are generated from this changelog; version-less assets and `SHA256SUMS.txt` are published for stable `/releases/latest/download/…` links; CI verifies the APK signing certificate.
- New bilingual README, full Persian guide, MIT license, contributing guide, code of conduct and security policy.

**Fixed**
- The version shown on the About page now always matches the release (read from `package.json`).

## [1.1.1] - 2026-12-09

### فارسی
- **کلید امضای اندروید عوض شد.** کلید قبلی به‌اشتباه در مخزن قرار گرفته بود؛ کلید جدید فقط رمزنگاری‌شده در مخزن است و CI آن را با Secrets گیت‌هاب باز می‌کند.
- اگر نسخه 1.0.0 یا 1.1.0 را نصب کرده‌اید: یک بار از داخل برنامه پشتیبان بگیرید ← برنامه قدیمی را حذف کنید ← این نسخه را نصب کنید ← پشتیبان را بازگردانی کنید. نسخه‌های بعدی مثل قبل روی هم نصب می‌شوند.

### English
- **New Android signing key.** The previous key had been committed by mistake; the new keystore is stored only encrypted and decrypted in CI with Actions secrets.
- Users of 1.0.0/1.1.0 must back up, uninstall, install 1.1.1 and restore once; later updates install over it normally.

## [1.1.0] - 2026-12-09

### فارسی
- نسخه وب روی <https://taraz.lmnop.dpdns.org> (قابل نصب به‌عنوان برنامه، کاملاً آفلاین بعد از اولین باز شدن).
- همگام‌سازی اختیاری و رمزنگاری‌شده سرتاسری بین چند دستگاه با «کد همگام‌سازی» و QR؛ سرور فقط داده رمزشده می‌بیند.
- حل تعارض بدون از دست رفتن داده، حذف داده‌ها از سرور با یک دکمه، سرور شخصی (Node.js) با همان پروتکل.

### English
- Web app at <https://taraz.lmnop.dpdns.org> (installable PWA, fully offline after the first load).
- Optional end-to-end encrypted multi-device sync with sync codes and QR; the server only stores ciphertext.
- Lossless conflict handling, one-tap server data deletion, self-hostable Node sync server speaking the same protocol.

## [1.0.0] - 2026-12-09

### فارسی
- اولین نسخه: برنامه اندروید (APK) و ویندوز (نصبی و بدون نصب).
- حساب‌ها، درآمد/هزینه/انتقال، دسته‌بندی، بودجه، تراکنش‌های تکراری، اهداف پس‌انداز، تقویم شمسی، گزارش‌ها با خروجی CSV/Excel/PDF.
- پشتیبان JSON و پشتیبان رمزدار، نقاط بازیابی خودکار، قفل با PIN، تومان/ریال، فارسی/انگلیسی، پوسته تیره و روشن.

### English
- First release: Android APK and Windows installer + portable EXE.
- Accounts, income/expense/transfers, categories, budgets, recurring transactions, savings goals, Jalali calendar, reports with CSV/XLSX/PDF export.
- JSON and encrypted backups, automatic restore points, PIN lock, Toman/Rial, Persian/English, dark and light themes.

[Unreleased]: https://github.com/Mhmdsphr1234/taraz/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/Mhmdsphr1234/taraz/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/Mhmdsphr1234/taraz/releases/tag/v1.1.1
[1.1.0]: https://github.com/Mhmdsphr1234/taraz/blob/main/CHANGELOG.md#110---2026-12-09
[1.0.0]: https://github.com/Mhmdsphr1234/taraz/blob/main/CHANGELOG.md#100---2026-12-09
