<div align="center">

<img src="public/favicon.svg" width="96" height="96" alt="Taraz logo">

# تراز

**مدیریت مالی شخصی؛ آفلاین، خصوصی، رایگان**

حساب‌ها، درآمد و هزینه، بودجه، اهداف و بدهی و طلب با تقویم شمسی. همه‌چیز روی دستگاه خودتان می‌ماند.

[![نسخه](https://img.shields.io/github/v/release/Mhmdsphr1234/taraz?label=%D9%86%D8%B3%D8%AE%D9%87&color=7c6cff)](https://github.com/Mhmdsphr1234/taraz/releases/latest)
[![دانلود](https://img.shields.io/github/downloads/Mhmdsphr1234/taraz/total?label=%D8%AF%D8%A7%D9%86%D9%84%D9%88%D8%AF&color=2ee59d)](https://github.com/Mhmdsphr1234/taraz/releases)
[![CI](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml/badge.svg)](https://github.com/Mhmdsphr1234/taraz/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/Mhmdsphr1234/taraz?color=blue)](LICENSE)

[**⬇️ دانلود**](#-دانلود) · [**🌐 نسخه وب**](https://taraz.lmnop.dpdns.org) · [**📖 راهنما**](docs/GUIDE.fa.md) · [**English**](README.en.md)

<img src="docs/screenshots/desktop-fa-dark-dashboard.png" width="820" alt="داشبورد تراز روی کامپیوتر">

<table>
  <tr>
    <td><img src="docs/screenshots/mobile-fa-dark-dashboard.png" width="200" alt="داشبورد"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-accounts.png" width="200" alt="کارت‌ها"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-add-txn.png" width="200" alt="ثبت تراکنش"></td>
    <td><img src="docs/screenshots/mobile-fa-dark-debts.png" width="200" alt="بدهی و طلب"></td>
  </tr>
</table>

</div>

<div dir="rtl">

## ✨ امکانات

- 💳 کارت‌ها و حساب‌ها با موجودی دقیق و ترتیب دلخواه
- 🔁 درآمد، هزینه و انتقال با جستجو و فیلتر
- 📊 بودجه هفتگی و ماهانه با هشدار نزدیک سقف
- ⏰ تراکنش‌های تکراری مثل قسط، اجاره و حقوق
- 🎯 اهداف پس‌انداز با نمایش پیشرفت
- 🤝 بدهی و طلب با پرداخت قسطی و یادآوری سررسید
- 🗓️ تقویم مالی شمسی و گزارش‌ها با خروجی Excel و PDF
- 💾 پشتیبان رمزدار و همگام‌سازی اختیاری بین گوشی و کامپیوتر
- 🎨 فارسی و انگلیسی، تومان و ریال، پوسته تیره و روشن، قفل PIN

## ⬇️ دانلود

| سیستم | دانلود |
|---|---|
| 🤖 اندروید ۷+ | [**Taraz.apk**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz.apk) |
| 🪟 ویندوز ۱۰/۱۱ (نصبی) | [**Taraz-Setup.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Setup.exe) |
| 🪟 ویندوز (بدون نصب) | [**Taraz-Portable.exe**](https://github.com/Mhmdsphr1234/taraz/releases/latest/download/Taraz-Portable.exe) |
| 🌐 وب | [**taraz.lmnop.dpdns.org**](https://taraz.lmnop.dpdns.org) |

لینک‌ها همیشه آخرین نسخه را می‌دهند. نسخه جدید را **روی نسخه قبلی نصب کنید؛ داده‌ها می‌مانند.** همه نسخه‌ها: [Releases](https://github.com/Mhmdsphr1234/taraz/releases) · [تغییرات](CHANGELOG.md)

## 🔒 حریم خصوصی

- بدون اینترنت کامل کار می‌کند و داده‌ها فقط روی دستگاه شماست.
- بدون حساب کاربری، تبلیغ، ردیاب یا CDN؛ هرگز اطلاعات بانکی نمی‌خواهد.
- همگام‌سازی پیش‌فرض خاموش است و اگر روشن شود رمزنگاری سرتاسری دارد ([جزئیات](docs/SYNC.md)).

<details>
<summary><b>📲 راهنمای نصب و به‌روزرسانی</b></summary>

- **اندروید:** APK را باز کنید ← اجازه **Install unknown apps** ← **Install**. اگر Play Protect هشدار داد: **More details ← Install anyway**.
- **ویندوز:** فایل را اجرا کنید. اگر پیام آبی SmartScreen آمد: **More info ← Run anyway**.
- **به‌روزرسانی:** «درباره برنامه» ← **بررسی نسخه جدید**، و نصب روی همان نسخه قبلی. نسخه وب خودش به‌روز می‌شود.
- فقط اگر اندروید 1.0.0 یا 1.1.0 دارید: یک بار پشتیبان ← حذف ← نصب ← بازگردانی.

راهنمای کامل قدم‌به‌قدم: [docs/GUIDE.fa.md](docs/GUIDE.fa.md)
</details>

<details>
<summary><b>🛠️ ساخت از روی کد</b></summary>

نیازمندی: [Node.js](https://nodejs.org) ۲۲ یا بالاتر.

```bash
git clone https://github.com/Mhmdsphr1234/taraz.git
cd taraz
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # خروجی در dist/
```

ساخت اندروید، ویندوز و انتشار نسخه: [راهنمای برنامه‌نویس‌ها](docs/GUIDE.fa.md#۷-برای-برنامهنویسها)
</details>

<details>
<summary><b>🖥️ سرور همگام‌سازی شخصی</b></summary>

```bash
cd server && npm install && npm run build && npm start   # پورت 8787
```

در برنامه: **همگام‌سازی ← پیشرفته: سرور همگام‌سازی** ← آدرس سرور. جزئیات: [SYNC.md](docs/SYNC.md) · [DEPLOY.md](docs/DEPLOY.md)
</details>

<details>
<summary><b>🧱 فناوری‌ها</b></summary>

React · TypeScript · Vite · Tailwind CSS · Dexie (IndexedDB) · Zod · PWA · Capacitor (اندروید) · Electron (ویندوز) · Cloudflare Workers + Durable Objects · Node.js + SQLite · Vitest + Playwright
</details>

<details>
<summary><b>🤝 مشارکت و امنیت</b></summary>

- اول [CONTRIBUTING.md](CONTRIBUTING.md) و [آیین‌نامه رفتاری](CODE_OF_CONDUCT.md) را بخوانید.
- [گزارش اشکال](https://github.com/Mhmdsphr1234/taraz/issues/new?template=bug_report.yml) · [پیشنهاد قابلیت](https://github.com/Mhmdsphr1234/taraz/issues/new?template=feature_request.yml)
- مشکل امنیتی را عمومی گزارش نکنید: [SECURITY.md](SECURITY.md)
</details>

**مجوز:** [MIT](LICENSE) © 2026 Mhmdsphr1234

</div>
