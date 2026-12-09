<div dir="rtl">

# تراز – مدیریت هوشمند مالی شما

تراز یک برنامه شخصی برای مدیریت پول است: حساب‌ها و کارت‌ها، درآمد، هزینه، انتقال، بودجه، تراکنش‌های تکراری، اهداف پس‌انداز، تقویم مالی، گزارش‌ها، پشتیبان‌گیری و همگام‌سازی.
همه‌چیز **آفلاین** و روی دستگاه خودتان ذخیره می‌شود. بدون تبلیغ، بدون ردیابی، بدون نیاز به حساب کاربری. هیچ فایلی از اینترنت (فونت، CDN و …) بارگذاری نمی‌شود.

> تراز بانک نیست: هرگز شماره کارت، CVV2 یا رمز بانکی نمی‌خواهد. «حساب» فقط یک نام دلخواه است.

![داشبورد دسکتاپ](docs/screenshots/desktop-fa-dark-dashboard.png)

---

## دانلود نسخه آماده (ساده‌ترین راه)

فایل‌های آماده در صفحه **Releases** گیت‌هاب هستند: <https://github.com/Mhmdsphr1234/taraz/releases/latest>
(در صفحه پروژه، ستون سمت راست ← **Releases**. بخش **Assets** را باز کنید.)

| فایل | برای |
|---|---|
| `Taraz-1.0.0.apk` | گوشی اندروید (۷ به بالا) |
| `Taraz-Setup-1.0.0.exe` | ویندوز ۱۰/۱۱ – نصب کامل با آیکون روی دسکتاپ و منوی Start |
| `Taraz-Portable-1.0.0.exe` | ویندوز – بدون نصب، فقط دوبار کلیک |

(عدد نسخه در اسم فایل با هر نسخه جدید عوض می‌شود.)

### نصب روی اندروید

1. فایل `Taraz-….apk` را با گوشی دانلود کنید (یا از کامپیوتر به گوشی بفرستید).
2. روی فایل دانلودشده بزنید.
3. اگر پیام «نصب از منابع ناشناس» آمد: **Settings / تنظیمات** ← اجازه به همان برنامه (Chrome یا Files) برای **نصب برنامه‌های ناشناس** (Install unknown apps) ← برگردید و **Install / نصب** بزنید.
4. اگر Google Play Protect هشدار داد: **More details / جزئیات بیشتر** ← **Install anyway / در هر صورت نصب شود**.
5. آیکون «تراز» روی صفحه گوشی است. برنامه کاملاً آفلاین است و اینترنت لازم ندارد.

**به‌روزرسانی:** نسخه جدید APK را دانلود و روی همان قبلی نصب کنید. داده‌ها می‌مانند (همه نسخه‌ها با یک کلید امضا شده‌اند). اگر برنامه را **حذف (Uninstall)** کنید، داده‌هایش هم پاک می‌شود، پس قبلش پشتیبان بگیرید.

### نصب روی ویندوز

1. فایل `Taraz-Setup-….exe` را دانلود و اجرا کنید.
2. چون فایل امضای دیجیتال تجاری ندارد، ویندوز ممکن است پیام آبی **Windows protected your PC** (SmartScreen) نشان دهد: روی **More info** بزنید و بعد **Run anyway**.
3. مراحل نصب را با Next جلو بروید. آیکون «تراز» روی دسکتاپ و در منوی Start ساخته می‌شود.
4. نسخه **Portable** نصب لازم ندارد: فقط اجرایش کنید (همان پیام SmartScreen ممکن است بیاید).

داده‌های نسخه ویندوز در پوشه `%APPDATA%\Taraz` ذخیره می‌شوند و با بستن برنامه یا ریستارت پاک نمی‌شوند (نسخه نصبی و Portable از یک داده استفاده می‌کنند). حذف برنامه از Settings ← Apps داده‌ها را پاک **نمی‌کند**.

> داده‌های گوشی، ویندوز و مرورگر از هم جدا هستند. برای انتقال از «پشتیبان‌گیری» یا «همگام‌سازی» استفاده کنید.

---

## ۱. اجرای برنامه روی ویندوز (قدم‌به‌قدم)

**یک بار برای همیشه:**

1. Node.js را نصب کنید: به سایت <https://nodejs.org> بروید و نسخه **LTS** (۲۲ یا بالاتر) را دانلود و مثل یک برنامه معمولی نصب کنید (Next، Next، Finish).
2. کد برنامه را بگیرید: در صفحه گیت‌هاب پروژه روی دکمه سبز **Code** و بعد **Download ZIP** بزنید و فایل را در یک پوشه (مثلاً `D:\taraz`) از حالت فشرده خارج کنید.

**اجرا:**

3. پوشه `taraz` را باز کنید، در نوار آدرس بالای پنجره بنویسید `cmd` و Enter بزنید. یک پنجره سیاه باز می‌شود.
4. این دستور را کپی و در آن پنجره پیست کنید (فقط بار اول لازم است):

   ```
   npm install
   ```

5. برای ساختن نسخه نهایی و اجرای آن:

   ```
   npm run build
   npm run preview
   ```

6. مرورگر Edge یا Chrome را باز کنید و بروید به: <http://localhost:4173>

> برای ویرایش و دیدن تغییرات به‌صورت زنده (حالت توسعه) به‌جای مرحله ۵ بزنید `npm run dev` و آدرس <http://localhost:5173> را باز کنید.

بار اول زبان، واحد پول (تومان یا ریال) و نامتان را انتخاب کنید. با دکمه **«بارگذاری داده نمونه»** حدود ۱۱۰۰ تراکنش نمونه ساخته می‌شود تا ظاهر برنامه را ببینید (بعداً از تنظیمات ← «پاک کردن همه داده‌ها» حذفشان کنید).

---

## ۲. نصب به‌عنوان برنامه (PWA)

### ویندوز (Edge یا Chrome)

1. برنامه را مثل بالا باز کنید (`http://localhost:4173` یا آدرس منتشرشده).
2. در نوار آدرس روی آیکون **نصب** (یک مانیتور با فلش) بزنید، یا از منو ← **Apps / برنامه‌ها** ← **Install this site as an app**.
3. حالا «تراز» در منوی Start و Taskbar است و در پنجره جداگانه باز می‌شود.

### اندروید (Chrome)

(برای اندروید ساده‌تر است فایل APK بالا را نصب کنید.) نصب PWA روی گوشی فقط وقتی ممکن است که برنامه روی یک آدرس **HTTPS** منتشر شده باشد (این مرحله بعدی پروژه است).

1. آدرس منتشرشده برنامه را در Chrome باز کنید.
2. منوی ⋮ ← **Install app** یا **Add to Home screen**.
3. آیکون تراز روی صفحه اصلی گوشی اضافه می‌شود و مثل یک برنامه واقعی تمام‌صفحه باز می‌شود.

داخل برنامه، صفحه **درباره برنامه** هم دکمه نصب دارد (اگر مرورگر اجازه بدهد).

---

## ۳. استفاده آفلاین

* بعد از اولین باز شدن، همه فایل‌های برنامه (کد، فونت وزیرمتن و Inter، آیکون‌ها) در دستگاه ذخیره می‌شوند. بدون اینترنت هم برنامه کامل کار می‌کند.
* داده‌ها در IndexedDB همان مرورگر ذخیره می‌شوند. برنامه از مرورگر «ذخیره‌سازی ماندگار» می‌خواهد تا داده‌ها خودکار پاک نشوند (وضعیت در تنظیمات دیده می‌شود).
* **مهم:** پاک کردن داده‌های سایت/مرورگر، داده‌های تراز را هم پاک می‌کند. مرتب پشتیبان بگیرید.
* وقتی نسخه جدید آماده باشد پیام «نسخه جدید آماده است» با دکمه «بارگذاری مجدد» نمایش داده می‌شود.

---

## ۴. پشتیبان‌گیری و بازیابی

از منوی **پشتیبان‌گیری**:

| کار | توضیح |
|---|---|
| دانلود پشتیبان کامل (JSON) | یک فایل با همه حساب‌ها، تراکنش‌ها، بودجه‌ها، اهداف و تنظیمات دانلود می‌شود. |
| دانلود پشتیبان رمزدار | همان فایل با رمز شما رمزنگاری می‌شود (AES-256-GCM با کلید PBKDF2). **اگر رمز را فراموش کنید، فایل باز نمی‌شود.** |
| CSV تراکنش‌ها | برای Excel یا Google Sheets. |
| بازیابی از فایل | فایل JSON یا رمزدار تراز (یا خروجی نسخه قدیمی finance.html) را انتخاب کنید. برنامه فایل را بررسی می‌کند، تعداد حساب و تراکنش را نشان می‌دهد و **فقط بعد از تأیید شما** جایگزین می‌کند. قبل از جایگزینی، از داده‌های فعلی یک نقطه بازیابی ساخته می‌شود. |
| پشتیبان خودکار | روزانه یا هفتگی یک «نقطه بازیابی» داخل همین دستگاه ساخته می‌شود (۱۵ مورد آخر نگه داشته می‌شود). |
| نقاط بازیابی | قبل از بازیابی، تبدیل واحد پول و پاک کردن داده‌ها هم خودکار ساخته می‌شوند. هرکدام را می‌توانید بازگردانی یا دانلود کنید. |

> نقاط بازیابی داخل همان مرورگر هستند. برای امنیت واقعی، هر چند وقت یک بار فایل پشتیبان را دانلود و جای دیگری (فلش، Google Drive و …) نگه دارید.

---

## ۵. راه‌اندازی سرور همگام‌سازی (اختیاری)

برای اینکه گوشی و لپ‌تاپ داده یکسان داشته باشند، یک سرور کوچک روی کامپیوتر خودتان یا یک سرور شخصی راه بیندازید. داده‌ها فقط به همین سرور می‌روند.

**نیازمندی:** Node.js نسخه **22.13 یا بالاتر**.

در پوشه `taraz` پنجره cmd را باز کنید و:

```
cd server
npm install
npm run build
set TARAZ_TOKEN=یک-رمز-طولانی-و-تصادفی-مثل-k7Hq9xP2mV4rT8wZ
npm start
```

(در PowerShell به‌جای `set` بنویسید: `$env:TARAZ_TOKEN="..."`. روی لینوکس: `TARAZ_TOKEN=... npm start`)

پیام `Taraz sync server listening on http://0.0.0.0:8787` یعنی سرور روشن است. داده‌ها در `server/data/taraz-sync.db` ذخیره می‌شوند.

**در برنامه:** منوی **همگام‌سازی** ← آدرس سرور (مثلاً `http://localhost:8787`) و همان توکن را وارد کنید ← «آزمایش اتصال» ← «فعال‌سازی همگام‌سازی» ← «همگام‌سازی الان».

تنظیمات اختیاری سرور:

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `PORT` | `8787` | پورت |
| `TARAZ_DB` | `./data/taraz-sync.db` | مسیر فایل دیتابیس |
| `TARAZ_CORS` | `*` | آدرس مجاز برنامه، مثلاً `https://taraz.example.com` |
| `TARAZ_STATIC` | – | مسیر پوشه `dist` تا خود برنامه هم از همین سرور سرو شود |

**نکته مهم HTTPS:** اگر برنامه از یک آدرس `https://` باز شده باشد، مرورگر اجازه اتصال به سرور `http://` را نمی‌دهد. برای استفاده از روی اینترنت، سرور را پشت HTTPS قرار دهید (مثلاً Cloudflare Tunnel یا یک reverse proxy مثل Caddy/Nginx).

جزئیات فنی و محدودیت‌ها: [docs/SYNC.md](docs/SYNC.md)

---

## ۶. امکانات

* **حساب‌ها:** ساخت، ویرایش، بایگانی، بازگردانی، حذف (فقط اگر استفاده نشده). موجودی همیشه از تاریخچه محاسبه می‌شود.
* **تراکنش‌ها:** درآمد، هزینه، انتقال؛ ویرایش، کپی، حذف با تأیید، جزئیات؛ جستجو، فیلتر (نوع، حساب، دسته، بازه تاریخ شمسی)، مرتب‌سازی، نمایش ۱۰۰تایی با «نمایش بیشتر».
* **قوانین مالی:** فقط مبلغ صحیح مثبت (حداکثر ۱۵ رقم)، ارقام فارسی/عربی/انگلیسی پذیرفته می‌شوند، انتقال هرگز درآمد/هزینه حساب نمی‌شود، هیچ عملیاتی موجودی حساب مبدأ را منفی نمی‌کند، همه تغییرات اتمیک هستند.
* **دسته‌بندی‌ها:** پیش‌فرض‌های جدا برای درآمد و هزینه، دسته سفارشی با نام، رنگ و نماد؛ حذف فقط اگر استفاده نشده.
* **بودجه:** هفتگی، ماهانه (ماه شمسی در حالت فارسی) یا بازه دلخواه، هشدار نزدیک سقف (۸۰٪) و بیش از سقف، انتقال مانده به دوره بعد.
* **تراکنش‌های تکراری:** روزانه، هفتگی، ماهانه، سالانه، هر N روز؛ ثبت خودکار یا با تأیید؛ اگر برنامه بسته بوده، در اجرای بعدی بدون تکرار ثبت می‌شوند.
* **اهداف پس‌انداز:** مبلغ هدف، تاریخ، تصویر، افزودن پول و برداشت (فقط ردیابی؛ موجودی حساب‌ها تغییر نمی‌کند).
* **تقویم مالی:** نمای روزانه، هفتگی و ماهانه شمسی (شروع هفته از شنبه)، تراکنش‌ها و پرداخت‌های زمان‌بندی‌شده.
* **گزارش‌ها:** درآمد، هزینه، جریان نقدی، به تفکیک دسته، روند موجودی، مقایسه ماهانه و سالانه، فعالیت روزانه، عملکرد بودجه؛ خروجی **CSV**، **Excel (.xlsx)** و **PDF** (از طریق پنجره چاپ مرورگر ← Save as PDF).
* **تنظیمات:** زبان فارسی/انگلیسی، تومان/ریال با تبدیل صریح ×۱۰ / ÷۱۰، پوسته تیره/روشن/سیستم، رنگ بنفش یا نارنجی، نام، ارقام فارسی/انگلیسی، قالب تاریخ، حساب و دسته پیش‌فرض، قفل با PIN یا رمز.

---

## ۷. برای برنامه‌نویس‌ها

```
npm test            # ۶۳ تست خودکار (Vitest)
npm run build       # TypeScript + ساخت نسخه نهایی در dist/
npm run qa:e2e      # تست رابط کاربری در مرورگر (Playwright)
npm run qa:screens  # اسکرین‌شات ۳۶۰ و ۱۴۴۰ پیکسل + بررسی سرریز افقی
npm run qa:offline  # بررسی کار کردن بدون اینترنت
```

(اسکریپت‌های `qa:*` به `npx playwright install chromium` نیاز دارند.)

ساختار پوشه‌ها: `src/lib` (منطق خالص و تست‌شده: دفتر کل، تاریخ شمسی، پول، بودجه، تکرار، گزارش، رمزنگاری)، `src/db` (پایگاه داده و همه تغییرات اتمیک)، `src/services` (همگام‌سازی، خروجی‌ها، PWA)، `src/components`، `src/pages`، `src/hooks`، `server/` (سرور همگام‌سازی)، `tests/`.
ساختار دیتابیس و مهاجرت‌ها: [docs/DATABASE.md](docs/DATABASE.md)

### ساختن نسخه جدید اندروید و ویندوز (Release)

ساخت APK و EXE خودکار در GitHub Actions انجام می‌شود (فایل `.github/workflows/release.yml`):

1. در `package.json` عدد `"version"` را بالا ببرید (مثلاً `1.0.1`). همین عدد در اسم فایل‌ها و نسخه اندروید استفاده می‌شود.
2. تغییرات را commit کنید و یک تگ هم‌نام بسازید و push کنید:

   ```
   git commit -am "نسخه 1.0.1"
   git tag v1.0.1
   git push origin main --tags
   ```

3. حدود ۱۰ دقیقه بعد در تب **Actions** کار «Release» سبز می‌شود و در **Releases** نسخه `v1.0.1` با سه فایل `Taraz-1.0.1.apk`، `Taraz-Setup-1.0.1.exe` و `Taraz-Portable-1.0.1.exe` ساخته می‌شود. (از تب Actions ← Release ← **Run workflow** هم بدون تگ می‌شود اجرا کرد؛ آن‌وقت Release با نام `v` + نسخه package.json ساخته/به‌روز می‌شود.)

**کلید امضای اندروید:** در پوشه `android-signing/` است (`taraz-release.jks.base64` + رمزش در `signing.properties`). چون این مخزن خصوصی و شخصی است، کلید داخل مخزن نگه داشته شده تا CI بتواند از آن استفاده کند. **این دو فایل را هرگز حذف یا عوض نکنید و یک نسخه پشتیبان جای دیگر هم نگه دارید**؛ بدون همین کلید، نسخه‌های بعدی روی نسخه نصب‌شده نصب نمی‌شوند. اگر مخزن را عمومی کردید، کلید را از مخزن بیرون ببرید.

ساخت دستی (اختیاری): `npm run build:native` (نسخه وب مخصوص برنامه‌ها، بدون Service Worker، در `dist-native/`)، اندروید با `npm run android:apk` (نیاز به JDK 21 و Android SDK)، ویندوز با `npm run win:exe` (روی ویندوز). آیکون‌ها با `python3 scripts/native-icons.py` از آیکون‌های PWA ساخته می‌شوند.

</div>

---

## English

**Taraz** is an offline-first personal finance PWA (React + TypeScript + Vite + Tailwind, Dexie/IndexedDB, Zod, hand-drawn SVG charts, vite-plugin-pwa). Fonts (Vazirmatn, Inter) are bundled locally; the app makes no external requests.

### Run locally

```bash
npm install
npm run dev            # http://localhost:5173 (development)
npm run build && npm run preview   # http://localhost:4173 (production build, installable PWA)
npm test               # 63 Vitest tests
```

### Key design points

* Money is stored as integers in one currency (Toman or Rial). Conversion is an explicit, confirmed ×10 / ÷10 of every stored amount, blocked when not exact or when it would overflow.
* Balances are derived (`opening balance + ledger effects`), never stored. Transfers are never income/expense. Edits are validated with the old version removed; no change may leave an affected account negative. Every multi-record write is one Dexie transaction.
* Jalali calendar in Persian mode (three-select date input with round-trip validation, Jalali month/year boundaries, Saturday week start), Gregorian in English mode (Monday week start).
* Recurring items create transactions with deterministic UUIDs per (rule, date): catch-up on start is idempotent.
* Backups: Zod-validated JSON, AES-GCM (PBKDF2-SHA256, 250k iterations) encrypted backups, automatic restore points, confirmation before replacing data. CSV, XLSX (own minimal writer + fflate) and print-to-PDF report exports.
* Optional PIN/password lock (PBKDF2 salted hash). It hides the UI; it does not encrypt the local database.
* Sync: records carry UUID, version, updatedAt and tombstones; local changes are queued in a coalesced outbox. The self-hosted server (`server/`, Node 22.13+ with built-in `node:sqlite`, no native dependencies) is idempotent per op id and never overwrites a newer version from another device; conflicts are kept for the user to resolve. See `docs/SYNC.md`.

### Sync server

```bash
cd server && npm install && npm run build
TARAZ_TOKEN="a-long-random-secret" npm start     # listens on :8787, SQLite at server/data/
```

Optional env: `PORT`, `TARAZ_DB`, `TARAZ_CORS`, `TARAZ_STATIC` (serve `../dist` too). Put it behind HTTPS when used over the internet.

Schema and migrations: `docs/DATABASE.md`.

### Native apps (Android / Windows)

* `npm run build:native` builds the web app into `dist-native/` with `--mode native` (no service worker/manifest; CSP allows inline scripts for the Capacitor bridge).
* **Android:** Capacitor 8 project in `android/` (app id `ir.taraz.app`, minSdk 24, edge-to-edge with `env(safe-area-inset-*)`, light/dark system-bar icons follow the theme, back button closes sheets → goes back → exits on the dashboard). Release signing uses the keystore committed (base64) in `android-signing/`; `android/app/build.gradle` decodes it and reads the version from the root `package.json` (versionCode = major·10000 + minor·100 + patch).
* **Windows:** Electron shell in `electron/` (`main.cjs`), serving the files from a privileged `app://` scheme so IndexedDB persists in `%APPDATA%\Taraz`; single instance, min size 380×600, remembers window size, no menu/devtools when packaged. `npm run electron:prepare` copies `dist-native/` into `electron/web`; `electron-builder` makes the NSIS installer and the portable exe. Not code-signed (SmartScreen warning).
* **Release:** push a tag `vX.Y.Z` (or run the "Release" workflow manually) → tests, APK, EXEs, GitHub Release with `Taraz-X.Y.Z.apk`, `Taraz-Setup-X.Y.Z.exe`, `Taraz-Portable-X.Y.Z.exe`.
