<div align="center">

<img src="public/favicon.svg" width="112" height="112" alt="Taraz logo">

# تراز · Taraz

**مدیریت مالی شخصی؛ آفلاین، خصوصی، رایگان**

برنامه‌ای فارسی برای حساب‌ها، درآمد و هزینه، بودجه، اهداف پس‌انداز و بدهی و طلب، با تقویم شمسی. همه‌چیز روی دستگاه خودتان می‌ماند.

[![Latest release](https://img.shields.io/github/v/release/Mhmdsphr1234/taraz?label=%D9%86%D8%B3%D8%AE%D9%87&color=7c6cff)](https://github.com/Mhmdsphr1234/taraz/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Mhmdsphr1234/taraz/total?label=%D8%AF%D8%A7%D9%86%D9%84%D9%88%D8%AF&color=2ee59d)](https://github.com/Mhmdsphr1234/taraz/releases)
[![CI](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml/badge.svg)](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Mhmdsphr1234/taraz/actions/workflows/codeql.yml/badge.svg)](https://github.com/Mhmdsphr1234/taraz/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/github/license/Mhmdsphr1234/taraz?color=blue)](LICENSE)
[![Platforms](https://img.shields.io/badge/platform-Android%20%7C%20Windows%20%7C%20Web-0a1020)](#-دانلود)

[**🌐 نسخه وب**](https://taraz.lmnop.dpdns.org) · [**⬇️ دانلود**](#-دانلود) · [**📖 راهنمای کامل**](docs/GUIDE.fa.md) · [**English**](README.en.md)

<img src="docs/screenshots/desktop-fa-dark-dashboard.png" width="860" alt="داشبورد تراز روی دسکتاپ">

<table>
  <tr>
    <td><img src="docs/screenshots/mobile-fa-dark-dashboard.png" width="230" alt="داشبورد موبایل"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-accounts.png" width="230" alt="تب کارت‌ها با ترتیب دلخواه"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-add-txn.png" width="230" alt="ثبت تراکنش"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-calendar.png" width="230" alt="تقویم مالی شمسی"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-fa-dark-debts.png" width="230" alt="بدهی و طلب: جمع بدهی‌ها، طلب‌ها و خالص"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-debts-people.png" width="230" alt="خلاصه بدهی و طلب هر شخص"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-debt-form.png" width="230" alt="ثبت بدهی یا طلب با پیشنهاد نام اشخاص"></td>
    <td><img src="docs/screenshots/desktop-fa-dark-debts.png" width="230" alt="بدهی و طلب روی دسکتاپ"></td>
  </tr>
</table>

</div>

<div dir="rtl">

## ✨ امکانات

- 💳 **تب کارت‌ها** – همه کارت‌ها و حساب‌ها با موجودی؛ ترتیب دلخواه با کشیدن (یا فلش‌ها)، کارت پیش‌فرض برای هزینه و درآمد جدید، بایگانی. موجودی همیشه از تاریخچه محاسبه می‌شود و هیچ تراکنشی حساب را منفی نمی‌کند.
- 🔁 **درآمد، هزینه و انتقال** – جستجو، فیلتر بر اساس تاریخ شمسی، دسته و حساب؛ ارقام فارسی و انگلیسی.
- 📊 **بودجه** – هفتگی، ماهانه (ماه شمسی) یا بازه دلخواه، با هشدار نزدیک سقف.
- ⏰ **تراکنش‌های تکراری** – قسط، اجاره، حقوق؛ ثبت خودکار حتی اگر برنامه بسته بوده باشد.
- 🎯 **اهداف پس‌انداز** – با تصویر، تاریخ هدف و پیشرفت.
- 🤝 **بدهی و طلب** – ثبت بدهی‌هایتان به دیگران و طلب‌هایتان از دیگران (شخص، مبلغ، بابت، تاریخ و سررسید)؛ پرداخت قسطی یا کامل با محاسبه خودکار باقی‌مانده، جمع بدهی/طلب/خالص، خلاصه هر شخص، یادآوری سررسید در داشبورد و تقویم. اگر پول واقعاً از کارتی جابه‌جا شد، موجودی کارت درست تغییر می‌کند ولی درآمد یا هزینه حساب نمی‌شود.
- 🗓️ **تقویم مالی شمسی** – نمای روز، هفته و ماه (شروع هفته از شنبه).
- 📈 **گزارش‌ها** – جریان نقدی، دسته‌ها، روند موجودی، مقایسه ماه و سال؛ خروجی **CSV**، **Excel** و **PDF**.
- 💾 **پشتیبان‌گیری** – فایل JSON یا رمزدار (AES-256)، نقاط بازیابی خودکار.
- 🔄 **همگام‌سازی اختیاری** – گوشی و کامپیوتر با یک کد یا QR، **رمزنگاری سرتاسری**.
- ⬆️ **به‌روزرسانی بدون دردسر** – نسخه جدید روی قبلی نصب می‌شود و همه اطلاعات می‌ماند؛ دکمه «بررسی نسخه جدید» در صفحه «درباره برنامه» (فقط از GitHub، بدون ردیاب).
- 🎨 فارسی/انگلیسی، تومان/ریال، پوسته تیره و روشن، قفل با PIN.

## ⬇️ دانلود

| سیستم | فایل | توضیح |
|---|---|---|
| 🤖 **اندروید** ۷+ | [**Taraz.apk**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz.apk) | نصب مستقیم، بدون نیاز به اینترنت |
| 🪟 **ویندوز** ۱۰/۱۱ | [**Taraz-Setup.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Setup.exe) | نصب کامل با آیکون دسکتاپ و منوی Start |
| 🪟 **ویندوز** (بدون نصب) | [**Taraz-Portable.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Portable.exe) | فقط دوبار کلیک |
| 🌐 **وب / PWA** | [**taraz.lmnop.dpdns.org**](https://taraz.lmnop.dpdns.org) | در Chrome یا Edge باز کنید ← «نصب برنامه» |

لینک‌ها همیشه آخرین نسخه را دانلود می‌کنند. همه نسخه‌ها و یادداشت تغییرات: [Releases](https://github.com/Mhmdsphr1234/taraz/releases) · [CHANGELOG](CHANGELOG.md)

<details>
<summary><b>راهنمای سریع نصب</b></summary>

**اندروید:** فایل APK را باز کنید ← اگر پیام «منابع ناشناس» آمد، اجازه **Install unknown apps** را بدهید ← **Install**. اگر Play Protect هشدار داد: **More details ← Install anyway**.

**ویندوز:** فایل را اجرا کنید. چون امضای تجاری ندارد، ممکن است پیام آبی SmartScreen بیاید: **More info ← Run anyway**.

**به‌روزرسانی:** در برنامه به «درباره برنامه» ← **بررسی نسخه جدید** بروید (یا فایل جدید را از همین لینک‌ها بگیرید) و نسخه جدید را **روی همان قبلی** نصب کنید؛ لازم نیست برنامه را حذف کنید و همه داده‌ها می‌مانند. نسخه وب خودش به‌روز می‌شود و فقط دکمه «بارگذاری مجدد» را می‌زنید. (فقط اگر نسخه 1.0.0 یا 1.1.0 اندروید را دارید، یک بار پشتیبان بگیرید ← حذف ← نصب ← بازگردانی.)

راهنمای قدم‌به‌قدم با همه جزئیات: [docs/GUIDE.fa.md](docs/GUIDE.fa.md)
</details>

## 🔒 حریم خصوصی

- **اول آفلاین:** برنامه بدون اینترنت کامل کار می‌کند. داده‌ها فقط روی همان دستگاه (IndexedDB) ذخیره می‌شوند.
- **بدون حساب کاربری، تبلیغ یا ردیاب.** هیچ فونت یا فایلی از اینترنت (CDN) بارگذاری نمی‌شود.
- **تراز بانک نیست:** هرگز شماره کارت، CVV2 یا رمز بانکی نمی‌خواهد.
- **همگام‌سازی به‌طور پیش‌فرض خاموش است.** اگر روشنش کنید، داده‌ها روی دستگاه با کلیدی که از «کد همگام‌سازی» ساخته می‌شود رمزنگاری می‌شوند (AES-256-GCM). سرور فقط داده رمزشده می‌بیند و خود کد هیچ‌وقت به سرور نمی‌رود. جزئیات: [docs/SYNC.md](docs/SYNC.md)
- کد منبع باز است؛ هر کسی می‌تواند بررسی کند. گزارش مشکل امنیتی: [SECURITY.md](SECURITY.md)

## 🧱 فناوری‌ها

React 18 · TypeScript · Vite · Tailwind CSS · Dexie (IndexedDB) · Zod · vite-plugin-pwa · Capacitor (اندروید) · Electron (ویندوز) · Cloudflare Workers + Durable Objects (سرور همگام‌سازی) · Node.js + SQLite (سرور شخصی) · Vitest + Playwright

## 🛠️ ساخت از روی کد

نیازمندی: [Node.js](https://nodejs.org) نسخه ۲۲ یا بالاتر.

```bash
git clone https://github.com/Mhmdsphr1234/taraz.git
cd taraz
npm install
npm run dev        # حالت توسعه: http://localhost:5173
npm test           # تست‌های خودکار
npm run build      # نسخه نهایی در dist/
```

ساخت اندروید و ویندوز، و انتشار نسخه جدید: [راهنمای کامل ← برای برنامه‌نویس‌ها](docs/GUIDE.fa.md#۷-برای-برنامهنویسها)

## 🖥️ سرور همگام‌سازی شخصی

اگر نمی‌خواهید از سرور پیش‌فرض استفاده کنید، سرور خودتان را اجرا کنید (Node.js ۲۲.۱۳+):

```bash
cd server && npm install && npm run build && npm start   # پورت 8787
```

بعد در برنامه: **همگام‌سازی ← پیشرفته: سرور همگام‌سازی** ← آدرس سرور. همان رمزنگاری سرتاسری را دارد. جزئیات: [راهنمای کامل](docs/GUIDE.fa.md#سرور-شخصی-پیشرفته-اختیاری) · [docs/SYNC.md](docs/SYNC.md) · [docs/DEPLOY.md](docs/DEPLOY.md)

## 🤝 مشارکت

پیشنهاد، گزارش اشکال و Pull Request خوشحالمان می‌کند. لطفاً اول [CONTRIBUTING.md](CONTRIBUTING.md) و [آیین‌نامه رفتاری](CODE_OF_CONDUCT.md) را بخوانید.

- 🐞 [گزارش اشکال](https://github.com/Mhmdsphr1234/taraz/issues/new?template=bug_report.yml)
- 💡 [پیشنهاد قابلیت](https://github.com/Mhmdsphr1234/taraz/issues/new?template=feature_request.yml)
- 🔐 مشکل امنیتی؟ عمومی گزارش نکنید: [SECURITY.md](SECURITY.md)

## 📄 مجوز

[MIT](LICENSE) © 2026 Mhmdsphr1234

</div>
