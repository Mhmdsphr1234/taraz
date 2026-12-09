<div dir="rtl">

# تراز – مدیریت هوشمند مالی شما

تراز یک برنامه شخصی برای مدیریت پول است: حساب‌ها و کارت‌ها، درآمد، هزینه، انتقال، بودجه، تراکنش‌های تکراری، اهداف پس‌انداز، تقویم مالی، گزارش‌ها، پشتیبان‌گیری و همگام‌سازی.
همه‌چیز **آفلاین** و روی دستگاه خودتان ذخیره می‌شود. بدون تبلیغ، بدون ردیابی، بدون نیاز به حساب کاربری. هیچ فایلی از اینترنت (فونت، CDN و …) بارگذاری نمی‌شود.

> تراز بانک نیست: هرگز شماره کارت، CVV2 یا رمز بانکی نمی‌خواهد. «حساب» فقط یک نام دلخواه است.

![داشبورد دسکتاپ](docs/screenshots/desktop-fa-dark-dashboard.png)

---

## سریع‌ترین راه: باز کردن سایت

آدرس برنامه: **<https://taraz.lmnop.dpdns.org>**

1. این آدرس را در **Chrome** (اندروید) یا **Edge / Chrome** (ویندوز) باز کنید.
2. نصب به‌عنوان برنامه:
   * **اندروید:** منوی ⋮ ← **Install app / نصب برنامه** (یا **Add to Home screen**).
   * **ویندوز:** در نوار آدرس روی آیکون **نصب** (مانیتور با فلش) بزنید ← **Install**.
3. از این به بعد «تراز» مثل یک برنامه معمولی باز می‌شود و **بدون اینترنت هم کامل کار می‌کند** (بعد از اولین باز شدن، همه فایل‌ها روی دستگاه ذخیره می‌شوند).

> **حالت پیش‌فرض آفلاین است.** داده‌ها فقط روی همان دستگاه می‌مانند و چیزی به اینترنت فرستاده نمی‌شود، مگر خودتان «همگام‌سازی» را روشن کنید (بخش ۵).
>
> اگر سایت روی اینترنت شما باز نشد (بعضی اپراتورها دامنه‌های `dpdns.org` را فیلتر می‌کنند)، فایل APK یا EXE پایین را نصب کنید؛ برنامه بدون سایت هم کامل کار می‌کند. فقط همگام‌سازی به دسترسی به همین سرور نیاز دارد.

---

## دانلود نسخه آماده (APK و EXE)

فایل‌های آماده در صفحه **Releases** گیت‌هاب هستند: <https://github.com/Mhmdsphr1234/taraz/releases/latest>
(در صفحه پروژه، ستون سمت راست ← **Releases**. بخش **Assets** را باز کنید.)

| فایل | برای |
|---|---|
| `Taraz-1.1.0.apk` | گوشی اندروید (۷ به بالا) |
| `Taraz-Setup-1.1.0.exe` | ویندوز ۱۰/۱۱ – نصب کامل با آیکون روی دسکتاپ و منوی Start |
| `Taraz-Portable-1.1.0.exe` | ویندوز – بدون نصب، فقط دوبار کلیک |

(عدد نسخه در اسم فایل با هر نسخه جدید عوض می‌شود.)

### نصب روی اندروید

1. فایل `Taraz-….apk` را با گوشی دانلود کنید (یا از کامپیوتر به گوشی بفرستید).
2. روی فایل دانلودشده بزنید.
3. اگر پیام «نصب از منابع ناشناس» آمد: **Settings / تنظیمات** ← اجازه به همان برنامه (Chrome یا Files) برای **نصب برنامه‌های ناشناس** (Install unknown apps) ← برگردید و **Install / نصب** بزنید.
4. اگر Google Play Protect هشدار داد: **More details / جزئیات بیشتر** ← **Install anyway / در هر صورت نصب شود**.
5. آیکون «تراز» روی صفحه گوشی است. برنامه کاملاً آفلاین است و اینترنت لازم ندارد.

**به‌روزرسانی:** نسخه جدید APK را دانلود و روی همان قبلی نصب کنید. داده‌ها می‌مانند (از نسخه 1.1.1 به بعد همه نسخه‌ها با یک کلید امضا می‌شوند). اگر برنامه را **حذف (Uninstall)** کنید، داده‌هایش هم پاک می‌شود، پس قبلش پشتیبان بگیرید.

> **اگر نسخه 1.0.0 یا 1.1.0 را نصب کرده‌اید:** کلید امضای اندروید از نسخه 1.1.1 عوض شده است، پس نسخه جدید روی آن‌ها نصب نمی‌شود (پیام «App not installed» / «برنامه نصب نشد»). یک بار این کار را بکنید: در برنامه قدیمی از **پشتیبان‌گیری** یک فایل پشتیبان بگیرید ← برنامه قدیمی را حذف کنید ← نسخه 1.1.1 را نصب کنید ← فایل پشتیبان را بازگردانی کنید. (اگر همگام‌سازی را روشن کرده بودید، با همان کد همگام‌سازی هم داده‌ها برمی‌گردند.) از این به بعد به‌روزرسانی‌ها مثل قبل روی هم نصب می‌شوند.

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

1. آدرس <https://taraz.lmnop.dpdns.org> (یا `http://localhost:4173` اگر خودتان اجرا کرده‌اید) را باز کنید.
2. در نوار آدرس روی آیکون **نصب** (یک مانیتور با فلش) بزنید، یا از منو ← **Apps / برنامه‌ها** ← **Install this site as an app**.
3. حالا «تراز» در منوی Start و Taskbar است و در پنجره جداگانه باز می‌شود.

### اندروید (Chrome)

1. آدرس <https://taraz.lmnop.dpdns.org> را در Chrome باز کنید.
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

## ۵. همگام‌سازی بین گوشی و کامپیوتر (اختیاری)

همگام‌سازی **به‌طور پیش‌فرض خاموش است**. هر کس نمی‌خواهد، همان حالت آفلاین را ادامه می‌دهد. اگر می‌خواهید گوشی و کامپیوتر (یا چند گوشی) داده یکسان داشته باشند:

**روی دستگاه اول** (همان که داده‌هایتان رویش است):

1. منوی **همگام‌سازی** ← **«ساخت فضای همگام‌سازی»**.
2. یک **کد همگام‌سازی** (۲۸ حرف و عدد، مثل `7KQ2-MX9D-…`) و یک **کد QR** نشان داده می‌شود.

**روی هر دستگاه دیگر:**

1. منوی **همگام‌سازی** ← کد را در کادر «کد همگام‌سازی» تایپ کنید (خط تیره و حروف کوچک/بزرگ مهم نیست) ← **«اتصال با کد»** ← تأیید.
   * یا روی گوشی اندروید **«اسکن کد QR»** را بزنید و دوربین را روی QR دستگاه اول بگیرید.
   * یا QR را با دوربین معمولی گوشی اسکن کنید؛ سایت تراز با کد آماده باز می‌شود.
2. اگر این دستگاه هنوز داده‌ای نداشته باشد، داده‌های دستگاه اول را می‌گیرد. اگر داشته باشد، داده‌های هر دو با هم ادغام می‌شوند.

از این به بعد همگام‌سازی خودکار است: هنگام باز شدن برنامه، وقتی اینترنت وصل می‌شود، چند ثانیه بعد از هر تغییر و هر ۵ دقیقه (وقتی برنامه باز است). دکمه **«همگام‌سازی الان»** هم هست. **بدون اینترنت هم همه‌چیز کار می‌کند**؛ تغییرات در صف می‌مانند و بعداً فرستاده می‌شوند.

* **امنیت:** داده‌ها روی خود دستگاه با کد شما رمزنگاری می‌شوند (AES-256-GCM). سرور فقط داده رمزشده می‌بیند و نمی‌تواند مبلغ‌ها، نام‌ها یا توضیحات را بخواند. خود کد هیچ‌وقت به سرور فرستاده نمی‌شود.
* **کد را مثل رمز عبور نگه دارید.** هر کس کد را داشته باشد می‌تواند داده‌های همگام‌شده را ببیند و تغییر دهد. روی هر دستگاه همگام‌شده با «نمایش کد و QR» دوباره می‌بینیدش.
* **تعارض:** اگر یک مورد روی دو دستگاه هم‌زمان (آفلاین) تغییر کند، چیزی پاک نمی‌شود؛ در همان صفحه انتخاب می‌کنید کدام نسخه بماند.
* **قطع همگام‌سازی:** «قطع همگام‌سازی روی این دستگاه» (داده‌ها روی دستگاه می‌مانند). **«حذف داده‌ها از سرور»** همه داده‌های رمزشده این فضا را از سرور پاک می‌کند.
* همگام‌سازی رایگان است. محدودیت‌ها برای جلوگیری از سوءاستفاده: هر مورد حداکثر حدود ۱ مگابایت (عکس‌های رسید معمولاً خیلی کمترند)، هر فضا حداکثر ۱۰۰ هزار مورد، و تعداد درخواست در دقیقه محدود است.

### سرور شخصی (پیشرفته، اختیاری)

سرور پیش‌فرض `https://taraz.lmnop.dpdns.org` است. اگر بخواهید سرور خودتان را داشته باشید (Node.js نسخه **22.13 یا بالاتر**)، در پوشه `taraz` پنجره cmd را باز کنید:

```
cd server
npm install
npm run build
npm start
```

پیام `Taraz sync server listening on http://0.0.0.0:8787` یعنی سرور روشن است (داده‌ها در `server/data/taraz-sync.db`). در برنامه: **همگام‌سازی** ← **پیشرفته: سرور همگام‌سازی** ← آدرس سرور خودتان، بعد «ساخت فضا» یا «اتصال با کد». سرور شخصی هم همان رمزنگاری سرتاسری را دارد و رمز یا توکن جداگانه لازم ندارد.

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `PORT` | `8787` | پورت |
| `TARAZ_DB` | `./data/taraz-sync.db` | مسیر فایل دیتابیس |
| `TARAZ_CORS` | – | آدرس‌های دیگر مجاز برای مرورگر، با کاما (مثلاً `https://taraz.example.com`). برنامه‌های اندروید و ویندوز همیشه مجازند. |
| `TARAZ_STATIC` | – | مسیر پوشه `dist` تا خود برنامه هم از همین سرور سرو شود (در این حالت سایت خودکار به همین سرور وصل می‌شود) |

**نکته HTTPS:** اگر برنامه از یک آدرس `https://` باز شده باشد، مرورگر اجازه اتصال به سرور `http://` را نمی‌دهد؛ سرور را پشت HTTPS قرار دهید (Cloudflare Tunnel، Caddy یا Nginx).

جزئیات فنی و محدودیت‌ها: [docs/SYNC.md](docs/SYNC.md) · انتشار روی Cloudflare: [docs/DEPLOY.md](docs/DEPLOY.md)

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

**کلید امضای اندروید:** فایل کلید فقط به‌صورت **رمزنگاری‌شده** در مخزن است: `android-signing/taraz-release.jks.enc` (AES-256-CBC با PBKDF2، ۲۰۰٬۰۰۰ تکرار). رمز باز کردن آن و رمز خود کلید فقط در **GitHub Secrets** مخزن نگه داشته می‌شوند (Settings ← Secrets and variables ← Actions): `TARAZ_KEYSTORE_PASSPHRASE` (رمز باز کردن فایل `.enc`) و `TARAZ_KEYSTORE_PASSWORD` (رمز keystore و کلید، alias `taraz`). CI هنگام ساخت، فایل را باز می‌کند، APK را امضا می‌کند و فایل باز شده را پاک می‌کند. یک نسخه پشتیبان از کلید و دو رمز را بیرون از مخزن، جای امن نگه دارید. **این کلید هرگز نباید عوض شود**؛ با کلید دیگر، نسخه‌های بعدی روی نسخه نصب‌شده نصب نمی‌شوند. هیچ‌وقت کلید باز شده (`.jks`) یا رمزها را commit نکنید. ساخت دستی امضاشده: فایل را با `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in android-signing/taraz-release.jks.enc -out android-signing/taraz-release.jks` باز کنید و هنگام ساخت متغیر `TARAZ_KEYSTORE_PASSWORD` را بدهید؛ بدون این‌ها APK بدون امضا ساخته می‌شود.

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
* Sync (optional, off by default): records carry UUID, version, updatedAt and tombstones; local changes are queued in a coalesced outbox. End-to-end encrypted with keys derived from a per-space sync code (PBKDF2 → HKDF → AES-256-GCM + HMAC); the server stores only ids, versions, timestamps, tombstone flags and ciphertext. Same rules on the Cloudflare Worker (Durable Object per space) and the self-hosted Node server: idempotent per op id, never overwrites a newer version from another device, conflicts kept for the user. See `docs/SYNC.md`.

### Sync server

```bash
cd server && npm install && npm run build
npm start     # listens on :8787, SQLite at server/data/, protocol v2 (E2E, many sync spaces, no shared token)
```

Optional env: `PORT`, `TARAZ_DB`, `TARAZ_CORS` (extra browser origins, comma separated), `TARAZ_STATIC` (serve `../dist` too). Put it behind HTTPS when used over the internet.

Public deployment: Cloudflare Worker `taraz` on <https://taraz.lmnop.dpdns.org> (PWA + `/api` on one origin, SQLite Durable Object per sync space) – see `docs/DEPLOY.md`.

Schema and migrations: `docs/DATABASE.md`.

### Native apps (Android / Windows)

* `npm run build:native` builds the web app into `dist-native/` with `--mode native` (no service worker/manifest; CSP allows inline scripts for the Capacitor bridge).
* **Android:** Capacitor 8 project in `android/` (app id `ir.taraz.app`, minSdk 24, edge-to-edge with `env(safe-area-inset-*)`, light/dark system-bar icons follow the theme, back button closes sheets → goes back → exits on the dashboard). Release signing: the keystore is committed only encrypted (`android-signing/taraz-release.jks.enc`, AES-256-CBC + PBKDF2 200k); CI decrypts it with the `TARAZ_KEYSTORE_PASSPHRASE` Actions secret and signs with `TARAZ_KEYSTORE_PASSWORD` (alias `taraz`). The key must never change. `android/app/build.gradle` signs only when both are present and reads the version from the root `package.json` (versionCode = major·10000 + minor·100 + patch).
* **Windows:** Electron shell in `electron/` (`main.cjs`), serving the files from a privileged `app://` scheme so IndexedDB persists in `%APPDATA%\Taraz`; single instance, min size 380×600, remembers window size, no menu/devtools when packaged. `npm run electron:prepare` copies `dist-native/` into `electron/web`; `electron-builder` makes the NSIS installer and the portable exe. Not code-signed (SmartScreen warning).
* **Release:** push a tag `vX.Y.Z` (or run the "Release" workflow manually) → tests, APK, EXEs, GitHub Release with `Taraz-X.Y.Z.apk`, `Taraz-Setup-X.Y.Z.exe`, `Taraz-Portable-X.Y.Z.exe`.
