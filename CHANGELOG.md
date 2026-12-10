# Changelog · تاریخچه تغییرات

All notable changes to Taraz are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Each release section is used as-is for the GitHub Release notes.

همه تغییرات مهم تراز در این فایل ثبت می‌شود. متن هر نسخه عیناً به‌عنوان یادداشت انتشار (Release) در گیت‌هاب استفاده می‌شود.

## [Unreleased]

## [1.4.0] - 2026-12-10

### فارسی

**بخش جدید «بدهی و طلب»**
- هم **بدهی** (پولی که شما به کسی بدهکارید) و هم **طلب** (پولی که کسی به شما بدهکار است) را ثبت کنید: نام شخص، مبلغ، بابت چه چیزی، تاریخ (تقویم شمسی)، تاریخ سررسید (اختیاری) و یادداشت.
- نام اشخاصی که قبلاً وارد کرده‌اید هنگام تایپ پیشنهاد می‌شود (ی/ي و ک/ك یکی حساب می‌شوند) و در بخش «اشخاص» می‌توانید نام کسی را در همه موارد یک‌جا عوض کنید.
- **پرداخت یا دریافت قسطی و کامل:** هر بار که بخشی از بدهی را پس دادید یا بخشی از طلب را گرفتید، مبلغ و تاریخش را ثبت کنید. مبلغ باقی‌مانده همیشه خودکار حساب می‌شود و بیشتر از باقی‌مانده نمی‌توان پرداخت ثبت کرد. وقتی همه‌اش پرداخت شود، مورد «تسویه شد» می‌شود. پرداخت‌ها قابل ویرایش و حذف‌اند.
- **اتصال اختیاری به کارت:** اگر پول واقعاً جابه‌جا شد، کارتش را انتخاب کنید (مثلاً «از کارت ملت قرض دادم» ← موجودی کارت کم می‌شود؛ «قرض گرفتم و به کارت ریختم» ← زیاد می‌شود؛ موقع پس‌دادن یا گرفتن هم می‌توانید کارت را انتخاب کنید). این جابه‌جایی‌ها موجودی کارت را تغییر می‌دهند ولی **هرگز درآمد یا هزینه حساب نمی‌شوند** (مثل انتقال) و در گزارش‌ها و بودجه‌ها نمی‌آیند. اگر کارتی انتخاب نکنید، فقط یک یادداشت است. قانون «موجودی منفی نشود» اینجا هم رعایت می‌شود.
- بالای صفحه جمع **بدهی‌های من**، **طلب‌های من** و **خالص** دیده می‌شود؛ فهرست بر اساس نوع، وضعیت (باز، معوق، تسویه‌شده) و شخص فیلتر می‌شود و بر اساس تاریخ سررسید مرتب است. موارد معوق قرمز مشخص می‌شوند و خلاصه هر شخص جدا نمایش داده می‌شود.
- **یادآوری سررسید:** بدهی/طلب‌هایی که سررسیدشان گذشته یا تا ۷ روز آینده است در کارت «قبض‌ها و پرداخت‌های پیش رو» داشبورد و با نقطه قرمز روی زنگ نمایش داده می‌شوند. تقویم هم تاریخ‌های سررسید را نشان می‌دهد. یک کارت خلاصه «بدهی و طلب» هم به داشبورد اضافه شد.
- جابه‌جایی‌های مربوط به بدهی و طلب در فهرست تراکنش‌ها (با فیلتر جداگانه) دیده می‌شوند؛ با زدن روی آن‌ها به همان بدهی می‌روید.
- خروجی CSV، اکسل (سه برگه: موارد، پرداخت‌ها، اشخاص) و PDF از همین صفحه؛ گزارش اکسل هم یک برگه بدهی و طلب دارد.
- دسترسی از منوی «بیشتر» (نوار پایین همان ۵ تب می‌ماند) و منوی کناری کامپیوتر.
- در پشتیبان و همگام‌سازی رمزنگاری‌شده هم هست. پشتیبان‌های نسخه‌های قبلی بدون مشکل بازگردانی می‌شوند و نسخه 1.3.0 هم پشتیبان جدید را (بدون بخش بدهی) باز می‌کند.
- اگر با چند دستگاه همگام‌سازی می‌کنید، همه را به 1.4.0 به‌روز کنید؛ اولین همگام‌سازی بعد از به‌روزرسانی یک بار همه چیز را دوباره از سرور می‌خواند تا چیزی جا نماند. اگر سرور شخصی دارید، آن را هم به‌روز کنید.

### English

**New: Debts & receivables («بدهی و طلب»)**
- Record both **debts** (I owe someone) and **receivables** (someone owes me): person, amount, what it is for, date (Jalali picker in Persian), optional due date and note.
- Person names autocomplete from names used before (Arabic/Persian ي/ی and ك/ک are treated as the same name); a People view summarises each person and can rename a person across all records at once.
- **Partial and full settlements** with amount and date; the remaining amount is always derived (amount − settlements, never stored), overpaying is rejected, status open/settled, settlements can be edited and deleted.
- **Optional link to a card:** if money really moved, pick the card (lent from card → balance goes down; borrowed into card → goes up; same when settling). These movements change balances but are a distinct kind – one-sided transfers – so they are **never income or expense** in reports, budgets or dashboard totals. Not linked = only a record. The no-negative-balance rule applies to every create, edit and delete; every change is one atomic transaction.
- Totals at the top (total I owe, total owed to me, net), list filterable by type/status/person and sorted by due date, overdue items highlighted, per-person summary.
- **Due-date reminders** reuse the dashboard's "Upcoming bills" card and bell dot (overdue or due within 7 days); the calendar shows due dates; new dashboard summary card.
- Debt movements appear in the Transactions list (own type filter) and open the debt when tapped; balance history includes them.
- Export as CSV, XLSX (items, settlements, people) and PDF (print); the report XLSX gets a debts sheet.
- Navigation: More menu (the 5-tab bottom bar is unchanged) and the desktop sidebar.
- Database: additive Dexie migration **v3** (new tables `debts`, `debtPayments`; nothing else touched; the sync pull cursor restarts once). Included in backups (optional keys, so older backups import and 1.3.0 ignores them), in end-to-end-encrypted sync (server table allow-list extended) and in currency conversion.
- Multi-device sync: update every device and any self-hosted server to 1.4.0 (older servers reject the new tables).

## [1.3.0] - 2026-12-10

### فارسی

**به‌روزرسانی بدون حذف برنامه**
- از این نسخه به بعد هر به‌روزرسانی **روی نسخه قبلی نصب می‌شود** و همه اطلاعات می‌ماند؛ لازم نیست برنامه را حذف کنید یا پشتیبان بگیرید و بازگردانی کنید.
- اندروید: هر نسخه با همان کلید امضای رسمی (از 1.1.1) امضا می‌شود و شماره نسخه داخلی (versionCode) خودکار از شماره نسخه ساخته می‌شود و همیشه بالاتر می‌رود (1.2.0 = 10200، 1.3.0 = 10300). سیستم ساخت قبل از انتشار، APK جدید را با APK نسخه قبلی مقایسه می‌کند و اگر کلید یا شماره نسخه درست نباشد، انتشار متوقف می‌شود.
- ویندوز: نصب‌کننده همان برنامه نصب‌شده را به‌روز می‌کند (همان شناسه و همان پوشه) و اطلاعات در `%APPDATA%\Taraz` می‌ماند؛ حذف برنامه هم اطلاعات را پاک نمی‌کند.
- وب: نسخه جدید خودش دانلود می‌شود و پیام «نسخه جدید آماده است – بارگذاری مجدد» نشان داده می‌شود؛ اطلاعات دست نمی‌خورد.
- دکمه جدید **«بررسی نسخه جدید»** در «درباره برنامه» (و میان‌بر در تنظیمات): فقط وقتی بزنید به گیت‌هاب وصل می‌شود، تغییرات نسخه جدید را نشان می‌دهد و لینک دانلود درست (APK برای اندروید، نصب‌کننده یا نسخه بدون نصب برای ویندوز) را در مرورگر باز می‌کند. بررسی خودکار روزی یک بار هم هست که پیش‌فرض خاموش است. هیچ اطلاعاتی از شما فرستاده نمی‌شود.

**تب جدید «کارت‌ها»**
- نوار پایین صفحه حالا ۵ تب دارد: داشبورد، **کارت‌ها**، تراکنش‌ها، گزارش‌ها، بیشتر (مناسب گوشی‌های کوچک ۳۶۰ پیکسل، فارسی و انگلیسی).
- در تب کارت‌ها همه کارت‌ها و حساب‌ها با موجودی و جمع کل دیده می‌شوند. ترتیبشان را با **کشیدن** دستگیره (روی گوشی و کامپیوتر) یا با **فلش‌های بالا/پایین** عوض کنید. ویرایش، بایگانی و حذف (فقط برای کارت استفاده‌نشده) هم همین‌جاست.
- همین ترتیب همه‌جا استفاده می‌شود: انتخاب کارت در فرم تراکنش و انتقال، داشبورد، گزارش‌ها و فیلترها. ترتیب در پشتیبان و همگام‌سازی هم ذخیره می‌شود.
- فرم **هزینه/درآمد جدید** حالا کارت اول فهرست را از قبل انتخاب می‌کند (یا کارتی که «پیش‌فرض کن» را رویش زده‌اید)، نه یک کارت نامربوط. **انتقال جدید** با دو کارت اول فهرست شروع می‌شود.
- بعد از به‌روزرسانی، کارتی که تا حالا پیش‌فرض بود اول فهرست قرار می‌گیرد و بقیه به ترتیب تاریخ ساخت؛ پشتیبان‌های قدیمی هم همین‌طور بازگردانی می‌شوند.

**رفع اشکال**
- وقتی سهمیه روزانه سرور همگام‌سازی تمام شود، پیام روشن «سرور همگام‌سازی موقتاً در دسترس نیست» نشان داده می‌شود؛ اطلاعات روی دستگاه امن می‌ماند.
- چند اصلاح امنیتی کوچک در سرور شخصی و ابزارهای ساخت (یافته‌های CodeQL و Dependabot).

### English

**Updates install in place**
- Every update now installs over the previous version and keeps all data – no uninstall, no backup/restore.
- Android: same release signing key since 1.1.1; `versionCode` is derived from the version (`major*10000 + minor*100 + patch`: 1.2.0 = 10200, 1.3.0 = 10300). The release workflow compares the new APK with the previous release's APK (package name, signing certificate, strictly higher versionCode) and fails otherwise.
- Windows: the NSIS installer upgrades the installed app in place (same `appId`, per-user install); data lives in `%APPDATA%\Taraz` (version-independent, shared with the portable exe, kept on uninstall); the storage origin `app://taraz` never changes.
- Web/PWA: the service worker downloads new versions and shows "A new version is ready – Reload"; IndexedDB is untouched.
- New **Check for updates** on the About page (shortcut in Settings): calls only `api.github.com/repos/Mhmdsphr1234/taraz/releases/latest` when tapped, compares versions, shows the release notes as plain text and opens the stable download link (`Taraz.apk` / `Taraz-Setup.exe` / `Taraz-Portable.exe`) in the external browser. Optional once-a-day check, off by default. No identifiers or data are sent.

**New Cards tab**
- The bottom bar has 5 tabs: Dashboard, **Cards**, Transactions, Reports, More (fits 360 px phones, both languages, safe-area aware).
- The Cards tab lists all cards/accounts with balances; reorder by drag-and-drop (touch, mouse, pen – works in the Android WebView and on desktop) or with up/down buttons (keyboard: ↑/↓ on the handle); pin a default card; edit, archive, delete (unused cards only).
- The order is stored per account (`order`, additive Dexie migration v2), included in backups and sync, and used everywhere accounts are listed (transaction and transfer pickers, dashboard, reports, filters).
- New expenses/income preselect the pinned default card or the top card; new transfers preselect the first two cards.
- Upgrade/old backups: the previous default card goes first, the rest by creation date. 1.2.0 backups import fine and 1.2.0 can still import 1.3.0 backups.

**Fixed**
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

[Unreleased]: https://github.com/Mhmdsphr1234/taraz/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/Mhmdsphr1234/taraz/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/Mhmdsphr1234/taraz/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Mhmdsphr1234/taraz/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/Mhmdsphr1234/taraz/releases/tag/v1.1.1
[1.1.0]: https://github.com/Mhmdsphr1234/taraz/blob/main/CHANGELOG.md#110---2026-12-09
[1.0.0]: https://github.com/Mhmdsphr1234/taraz/blob/main/CHANGELOG.md#100---2026-12-09
