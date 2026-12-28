# **ExpensePro — Expense Management System**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Netlify-0D9488?style=flat-square&logo=netlify)](https://expense-management-system-prakash.netlify.app/)
[![Backend](https://img.shields.io/badge/API-Render-2563EB?style=flat-square&logo=render)](https://expense-management-system-backend-s156.onrender.com/health)
[![Stack](https://img.shields.io/badge/Stack-MERN-0F172A?style=flat-square)](https://github.com/Prakashsaw/Expense-Management-System)
[![License: MIT](https://img.shields.io/badge/License-MIT-059669?style=flat-square)](LICENSE)

## 🌐 GitHub Repo
https://github.com/Prakashsaw/Expense-Management-System

## 🚀 Live Demo
- **Frontend (Netlify):** https://expense-management-system-prakash.netlify.app/
- **Backend Health Check (Render):** https://expense-management-system-backend-s156.onrender.com/health

---

## 📌 Overview
**ExpensePro** is a full-stack **MERN** personal and group expense management platform built with a modern **Nordic Trust** fintech design system (full **Light & Dark Mode**). It brings transaction tracking, budgets, savings goals, automated bill reminders, group expense splitting, interactive analytics, a 7-day account deletion workflow, and role-based **Super Admin** governance into one secure workspace.

---

## 🔥 Features

### **1. Authentication, Security & Verification**
- **Email & Password Auth:** Secure registration & login with **Bcrypt** hashing and email OTP verification.
- **Google OAuth 2.0:** One-click sign-in and sign-up via Passport.js.
- **JWT + Refresh Tokens:** Silent user token refresh interceptor with automatic retry and session-expiry handling, plus a dedicated isolated **Admin / Super Admin** refresh-token flow with proactive expiry prompt.
- **Password Recovery:** Forgot password & email-based reset flow.
- **Terms & Privacy Consent:** Mandatory acceptance enforced on signup and persisted in MongoDB (updated for **DPDP Act 2023**).
- **Dual-Provider Phone OTP (WhatsApp + SMS):** Configurable **`both` | `whatsapp` | `sms`** delivery via **Meta WhatsApp Cloud API (`v25.0`)** authentication templates and **Fast2SMS** (default `IN +91`, non-`+91` auto-routed to WhatsApp). Hardened with **CSPRNG + HMAC-SHA256 hashed OTPs**, 10-minute expiry, max 5 attempts, **60-second resend cooldown** (`HTTP 429`), and optional SMS fallback toggle (`PHONE_OTP_FALLBACK_TO_SMS=false`).
- **Per-Country Phone Validation & Mandatory Signup OTP:** Synced **42-country** digit-length/pattern rules enforced on both frontend inline validation and backend APIs, universal `"Mobile number"` placeholder, disabled Save/Send/Submit buttons until valid, full `+countryCode` display across profile/admin/exports, and mandatory OTP verification on signup whenever a phone number is provided.

### **2. Personal Finance & Analytics**
- **Unified Overview Dashboard:** Live KPI cards (Net Balance, Income, Expense, Savings Rate) defaulting to **Last 1 Year (`365`)** with full period selector matching Transactions (`7`, `30`, `90`, `365`, and `Custom` date range picker), cashflow chart, upcoming bills, budget watch, recent transactions, and group snapshot.
- **Transaction Ledger:** Add, edit, delete (non-destructive confirmation modal), categorize, filter by period/type/date range, and run **Advanced Multi-Filter Search**.
- **Bulk Import & Exports:** Import transactions from **CSV/Excel**, export filtered records to **Excel (`.xlsx`)**, and generate printable **PDF Reports**.
- **Interactive Analytics:** Responsive **Recharts** visualizations (Income vs. Expense bar charts, category breakdown donut charts, and spending insights).
- **Budgets & Spend Alerts:** Track monthly/category limits with progress bars and over-budget/threshold alerts.
- **Savings Goals Tracker:** Create milestones, allocate funds, and track progress toward targets.
- **Automated Bill Reminders:** Hourly scheduled job emailing reminders **7 days, 1 day, and on due date** (supports both Email & Google OAuth users).
- **Custom Categories:** Create, customize (icons & colors), and manage personal income/expense categories.
- **Unified Modern Forms:** Add/Edit modals across **Transactions**, **Budgets**, **Bill Reminders**, **Categories**, **Savings Goals**, and **Group Expenses** share one cohesive Trust Blue → Emerald Light/Dark design.

### **3. Shared Group Expenses**
- Rebuilt end-to-end **Group Expenses** experience with unified Light & Dark Mode UI/UX: create groups (`Family`, `Roommates`, `Travel`, `Friends`, `Other`), invite members via email, split expenses (`Equal`, `Custom`, `Percentage`, `Exact`), and track balances & settlements with full backend validation.
- Safe account deletion behavior: **solo groups are deleted**, while **shared groups retain history** with departed members anonymized as `"Deleted User"` (oldest remaining active member promoted to `Owner`).

### **4. Profile, Security & 7-Day Account Deletion**
- **Consolidated My Profile:** Inline editing with completion meter, secondary email OTP verification, and integrated **Security & Password** tab.
- **Email Preferences:** Toggle product update announcement emails on/off anytime (synced with 1-click signed `/unsubscribe` links).
- **Scheduled Account Deletion (7-Day Grace Period):**
  - Requires current password (**Email** users) or typing **`DELETE`** (**Google** users).
  - Daily countdown reminder emails sent at **09:00 AM IST (`Asia/Kolkata`)** with one-click cancel option.
  - Automatic full cascade cleanup across all user-linked MongoDB collections on Day 7.
  - Lifecycle alerts sent exclusively to **Super Admins**.

### **5. Admin Console, Two-Factor Auth (2FA) & Super Admin Governance**
- **Admin Two-Factor Authentication (2FA):**
  - **Authenticator App Primary (TOTP):** RFC 6238 support (`Google Authenticator`, `Microsoft Authenticator`, `Authy`, `1Password`) with **AES-256-GCM** encrypted secrets at rest, local PNG QR code generation (zero external QR APIs), manual Base32 setup key, `±1` step drift window, and **replay protection**.
  - **10 Single-Use Backup Recovery Codes:** `XXXX-XXXX` format, **HMAC-SHA256 hashed** at rest, displayed once with **Copy All** / **Download `.txt`**, mandatory save confirmation, and instant email alerts when used.
  - **Hardened Pre-Enrollment Email OTP:** CSPRNG 6-digit codes (TTL collection, 5-min expiry, 60s resend cooldown, max 3 resends, IST time/IP/device details). Once TOTP is enabled, Email OTP downgrade is strictly blocked (`403`).
  - **Security Guards & Alerts:** 5-min `ADMIN_2FA` challenge JWT rejected by `checkAdminAuth`, 5-fail/15-min lockout, re-authentication for 2FA changes, instant Brevo security alert emails, and **`SUPER_ADMIN` `Reset 2FA`** recovery (supports mutual recovery between Super Admins; blocks self-reset).
- **Platform Overview & Users:** Compact USD KPI metrics (`$2.08B`, `$11.13B`, etc.), sign-in provider & cashflow charts, searchable/filterable user directory, and Excel export.
- **Contact Inbox & Direct Email Replies:** Filter inquiries (`All` / `Open` / `Replied`) and reply directly from the Admin Console via Brevo with reply history.
- **Product Update Announcements (`SUPER_ADMIN` only):**
  - Safe batched sends capped at **50 emails/day** (reserves Brevo quota for OTPs/resets), deduplicated across Email & Google users, strict **60-day cooldown** per email, and automatic exclusion of unsubscribed & pending-deletion accounts.
  - **Send Selected Email Announcement** tab for comma/semicolon/newline-separated targeted/test sends with live parsed chips, `[TEST]` preview banner & cooldown toggles, instant results, and history logs.
  - **1-Click HMAC-Signed Unsubscribe** (`/unsubscribe` + `List-Unsubscribe` headers) with a clickable **`UNSUBSCRIBED`** KPI card and searchable **Unsubscribed Users** list.
- **Role-Based Admin Lifecycle (`ADMIN` vs `SUPER_ADMIN`):**
  - All new admin access requests require **Super Admin** approval (no allowlist bypass).
  - Super Admins can **approve**, **reject** (with email + optional reason), **deactivate**, **reactivate** (emails a brand-new 16-character security key), and review admin self-deactivation requests.
  - Regular active admins can request deactivation of their own account (routed to Super Admin).
  - **Super Admin-only Read-Only Deletion Requests Tab:** Track scheduled, cancelled, and completed user account deletions.
  - **Redesigned Collapsible Admin Console:** Smooth desktop collapsible sidebar (`256px` ↔ `76px`) with ultra-thin hover-only scrollbar, aligned `72px` adaptive TopBar (`64px` mobile), compact `SUPER ADMIN` / `ADMIN` badge in the sidebar user tile, upgraded KPI tiles with semantic icon chips & `tabular-nums`, deep-sapphire hero card for Total Users, and centered fullscreen loader.
  - **Dedicated Full-Page Admin Profile:** Replaced the profile modal with a full-page **Admin Profile** view (accessible from sidebar `ACCOUNT → Admin Profile`, clickable user tile, and top-right dropdown) featuring a hero identity banner, full-width `Full Name`, `Email Address`, and `Phone Number` cards with `Edit` pill buttons, OTP phone verification, 2FA management, and lifecycle controls.
  - **Isolated Admin Refresh Tokens & Session Prompt:** Separate MongoDB `admin_refresh_tokens` store (**SHA-256 hashed only** with TTL cleanup), rotation on every refresh, **revoked-token reuse detection** (invalidates all sessions on replay), live `isActive`/`isRequestApproved` re-check, configurable `ADMIN_ACCESS_TOKEN_EXPIRY` (default `30m`, supports `30s`/`1m` for local testing) & `ADMIN_REFRESH_TOKEN_EXPIRY` (`7d`), proactive JWT `exp` timer + tab-wake detection + reactive `401` handling, and a modern **"Your Session Has Expired"** modal with a 5-min auto-logout countdown and server-side revocation on logout, deactivation, or 2FA reset.
  - Responsive mobile hamburger drawer and adaptive slim utility footer (`System Operational`, `v2.0`, scroll-to-top).

### **6. Modern UI/UX & Public Experience**
- **Nordic Trust Design System:** Clean slate neutrals, Trust Blue → Emerald accents, Crimson/Amber financial states, **`Inter`** font, and **`tabular-nums`** currency alignment.
- **Seamless Adaptive Light & Dark Mode:** Layered obsidian dark surfaces (`#0B0E13` → `#11151C` → `#171C24`) and rich tonal light/dark gradients across the **Public Header**, **Logged-in TopBar**, **Sidebar** (seamless aligned `72px` accent line across expanded & collapsed states), and full-width **Footer** (edge-to-edge copyright strip, **Socials** & Back-to-Top). Unified rounded-square theme toggle (`34×34`), consistent `( 👤 Name ⌄ )` profile pills, and accessible contrast across buttons, alerts, modals, dropdowns, and empty states.
- **Global Popup & DatePicker Polish:** App-wide `ConfigProvider getPopupContainer` keeps all Ant Design dropdowns and pickers anchored to their fields during scroll, with crisp Dark Mode readability for `DatePicker`, `RangePicker`, `TimePicker`, and native `<input type="date">` inputs.
- **Responsive Shell:** Sticky collapsible **Sidebar** with floating `< / >` edge toggle, mobile drawer, full-width adaptive **Header**, and full-width 5-column **Footer**.
- **Unified Landing Page & FAQ:** Single-scroll Home (`/`) featuring embedded **About**, **6-item FAQ teaser**, and **Contact Us** sections, a floating **Continue with Google** prompt, plus a dedicated searchable **`/faq`** page (18 questions with category chips & JSON-LD SEO).
- **Auth-Aware Public Pages:** Modern **Home**, **About**, **Contact**, **FAQ**, **Terms & Conditions**, and **Privacy Policy** pages keep the Sidebar when logged in and stay publicly accessible when logged out.

---

## 🛠 Tech Stack

### **Frontend**
- React 18, React Router v6, Ant Design v4, Bootstrap 5, Recharts v3, Axios, SheetJS (`xlsx`), FileSaver.js, Moment.js, Custom CSS Design Tokens

### **Backend**
- Node.js (`>=20.19.0`, pinned to `22.18.0`), Express.js, Mongoose, Passport (`passport-google-oauth20`), JWT (`jsonwebtoken`), Bcrypt, `otpauth` (RFC 6238 TOTP), `qrcode` (local PNG data URLs), `node-cron`, Nanoid, Validator, CORS

### **Services & Database**
- **Database:** MongoDB Atlas
- **Email:** Brevo API (primary transactional emails) / Nodemailer
- **WhatsApp & SMS OTP:** Meta WhatsApp Cloud API (`v25.0`) + Fast2SMS
- **Hosting:** Netlify (Frontend) & Render (Backend)

---

## ⚙️ Run Locally

### **Step 1: Clone the project**
```bash
git clone https://github.com/Prakashsaw/Expense-Management-System.git
cd Expense-Management-System
```

### **Step 2: Install dependencies**
```bash
# Frontend
cd client
npm install

# Backend
cd ../server
npm install
```

### **Step 3: Configure environment variables**

Create **`server/.env`**:
```env
MONGO_URL=
PORT=8000

BCRYPT_SALT=10
JWT_SECRETE_KEY=
EXPIRE_IN=1d

# Comma-separated approved admin emails auto-promoted to SUPER_ADMIN
SUPER_ADMIN_EMAILS=your-super-admin@example.com

# 64-char hex key (32 bytes) for AES-256-GCM encryption of Admin TOTP secrets
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
TOTP_ENCRYPTION_KEY=

# Comma-separated extra frontend origins (optional)
CORS_ORIGINS=https://your-frontend.netlify.app

# Google OAuth 2.0
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=

# Email (Brevo / SMTP)
BREVO_COMMON_API_KEY=
EMAIL_FROM=
EMAIL_HOST=
EMAIL_PORT=
EMAIL_USER=
EMAIL_PASS=

# Admin / Super Admin Session Token Expiry (use e.g. 30s or 1m locally to test, 30m in production)
ADMIN_ACCESS_TOKEN_EXPIRY=30m
ADMIN_REFRESH_TOKEN_EXPIRY=7d

# Phone OTP Delivery (both | whatsapp | sms)
PHONE_OTP_PROVIDER=both
PHONE_OTP_FALLBACK_TO_SMS=false
PHONE_OTP_EXPIRY_MINUTES=10

# WhatsApp Cloud API (Meta Business Platform)
WHATSAPP_GRAPH_API_VERSION=v25.0
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_BUSINESS_ACCOUNT_ID=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_OTP_TEMPLATE_NAME=expensepro_otp_verify
WHATSAPP_OTP_TEMPLATE_LANG=en

# SMS OTP (India +91 via Fast2SMS)
FAST2SMS_API_KEY=
```

Create **`client/.env`**:
```env
REACT_APP_SERVER_URL=http://localhost:8000
```

> **Note:** On **Netlify**, set `REACT_APP_SERVER_URL` to your deployed Render backend URL (and `CI=false` if desired). On **Render**, set `SUPER_ADMIN_EMAILS`, `TOTP_ENCRYPTION_KEY` (keep a backup in your password manager — losing it invalidates encrypted TOTP secrets), `ADMIN_ACCESS_TOKEN_EXPIRY=30m`, `ADMIN_REFRESH_TOKEN_EXPIRY=7d`, and your `PHONE_OTP_*` / `WHATSAPP_*` variables, and use **`npm install`** as the Build Command. The legacy `ALLOWED_ADMIN_EMAILS` variable is no longer used. Node `>=20.19.0` is pinned via `server/.node-version` and `server/package.json`.

### **Step 4: Start both servers**
```bash
# Terminal 1 — Backend (runs on http://localhost:8000)
cd server
npm start

# Terminal 2 — Frontend (runs on http://localhost:3000)
cd client
npm start
```

### **Step 5: Verify**
- Health check: `http://localhost:8000/health`
- Frontend app: `http://localhost:3000`

---

## 🏗 Project Structure
```text
├── client/                  # React frontend (Netlify)
│   ├── public/
│   └── src/
│       ├── components/      # Layout (Sidebar, Header, Header1, Footer), Analytics, common (ThemeToggle, ProfileCircleIcon, OtpChannelSelector, PhoneNumberInput, AdminSessionModal)
│       ├── contexts/        # ThemeContext (Light / Dark Mode)
│       ├── data/            # faqData.js (18 curated FAQs)
│       ├── hooks/           # useApi, useAuth, useCategories
│       ├── pages/           # Dashboard, Transactions, Budgets, Goals, Bills, Groups, Profile, FAQ, Unsubscribe, Admin (Collapsible Shell, Full-Page Profile, 2FA, Announcements, Selected Email), Auth, Legal
│       ├── styles/          # AuthPages, HomeHeader, legacy page styles
│       └── utils/           # baseURL, axiosInterceptor, formatters (USD compact), exportPdfReport, categoryIcons
└── server/                  # Express + MongoDB backend (Render, Node >=20.19.0)
    ├── config/              # DB connection, partial index & SUPER_ADMIN bootstrap
    ├── controllers/         # Users, Admin, AdminTwoFactor, Announcements, Transactions, Budgets, Goals, Bills, Categories, Groups, Deletion
    ├── middleware/          # userAuth, adminAuth (+ checkSuperAdmin, rejects ADMIN_2FA challenge JWTs)
    ├── models/              # Mongoose schemas & TTL indexes (incl. adminloginotps, admin_refresh_tokens & productannouncement*)
    ├── routes/              # REST API routes (/api/v1/*)
    ├── services/            # Brevo email, billReminderScheduler, accountDeletionScheduler
    └── utils/               # Email templates, otpDeliveryService (WhatsApp + SMS), adminTokenUtils, totpUtils (AES-256-GCM), unsubscribeToken (HMAC), phoneUtils (42-country rules)
```

---

## 📸 Screenshots

### **Public Landing, FAQ & Footer**
| Home Hero (Dark Mode) | Home Hero (Light Mode) |
| :---: | :---: |
| ![Home Hero Dark](docs/screenshots/01-home-hero-dark.png) | ![Home Hero Light](docs/screenshots/02-home-hero-light.png) |

| Embedded Features Overview | Embedded Contact Us Section |
| :---: | :---: |
| ![Features Overview](docs/screenshots/03-home-about-faq-contact.png) | ![Contact Us Section](docs/screenshots/03-home-about-faq-contact-02.png) |

| Searchable FAQ & Category Chips | FAQ Accordion View |
| :---: | :---: |
| ![FAQ Search & Categories](docs/screenshots/04-faq-page-01.png) | ![FAQ Accordion](docs/screenshots/04-faq-page-02.png) |

**Full Responsive Footer (Quick Links, Support & Legal, Socials & Contact)**

![Full Footer](docs/screenshots/13-full-footer.png)

---

### **Authentication**
| User Sign In | User Sign Up (Country Code & Consent) |
| :---: | :---: |
| ![User Login](docs/screenshots/05-login.png) | ![User Sign Up](docs/screenshots/06-signup.png) |

---

### **Personal Finance Dashboard, Transactions & Analytics**
| Dashboard Overview (KPIs & Bills) | Dashboard (Recent, Budgets & Groups) |
| :---: | :---: |
| ![Dashboard Overview](docs/screenshots/07-dashboard-01.png) | ![Dashboard Lower Section](docs/screenshots/07-dashboard-02.png) |

**Transactions Ledger & Multi-Filter Search**

![Transactions Ledger](docs/screenshots/08-transactions.png)

| Analytics (KPIs & Cashflow Trend) | Analytics (Breakdown Donuts & Categories) |
| :---: | :---: |
| ![Analytics Trend](docs/screenshots/09-analytics-01.png) | ![Analytics Breakdown](docs/screenshots/09-analytics-02.png) |

---

### **Budgets & Savings Goals**
| Budget Management Summary (1/3) | Budget Category Cards (2/3) |
| :---: | :---: |
| ![Budget Summary](docs/screenshots/10-budgets-and-goals-01.png) | ![Budget Cards](docs/screenshots/10-budgets-and-goals-02.png) |

**Savings Goals Tracker (3/3)**

![Savings Goals](docs/screenshots/10-budgets-and-goals-03.png)

---

### **Bill Reminders, Categories & Group Expenses**
| Bill Reminders & Notifications (1/3) | Custom Categories (2/3) |
| :---: | :---: |
| ![Bill Reminders](docs/screenshots/11-bills-and-groups-01.png) | ![Custom Categories](docs/screenshots/11-bills-and-groups-02.png) |

**Group Expenses & Settlements (3/3)**

![Group Expenses Settlement](docs/screenshots/11-bills-and-groups-03.png)

---

### **My Profile, Email Preferences & 7-Day Account Deletion**
| Personal Details & Completion Meter (1/4) | Personal Details Continued (2/4) |
| :---: | :---: |
| ![Profile Personal Details Top](docs/screenshots/12-profile-security-01.png) | ![Profile Personal Details Bottom](docs/screenshots/12-profile-security-02.png) |

| Security, Secondary Email & Password (3/4) | Email Preferences & 7-Day Account Deletion (4/4) |
| :---: | :---: |
| ![Profile Security & Password](docs/screenshots/12-profile-security-03.png) | ![Email Preferences & Danger Zone](docs/screenshots/12-profile-security-04.png) |

---

### **Admin Console, Two-Factor Auth (2FA) & Super Admin Governance**
> *Note: Admin dashboard screenshots below show the previous layout; updated screenshots of the redesigned collapsible sidebar, full-page Admin Profile, and session-expiry modal will be added shortly.*

| Admin Sign In — Step 1 (1/2) | Admin 2FA — Step 2 TOTP Verification (2/2) |
| :---: | :---: |
| ![Admin Login Step 1](docs/screenshots/14-admin-login-2fa-01.png) | ![Admin Login Step 2 TOTP](docs/screenshots/14-admin-login-2fa-02.png) |

| Admin Overview & Compact USD Metrics | Admin Management & 2FA Status Badges |
| :---: | :---: |
| ![Admin Overview](docs/screenshots/15-admin-overview-01.png) | ![Admin Management 2FA](docs/screenshots/16-admin-management-2fa.png) |

---

### **Product Update Announcements & Unsubscribe Management (`SUPER_ADMIN`)**
| Daily Quota & Eligibility Overview (1/4) | Compose & Send Batch (2/4) |
| :---: | :---: |
| ![Announcements Quota](docs/screenshots/17-admin-announcements-01.png) | ![Announcements Composer](docs/screenshots/17-admin-announcements-02.png) |

| Batch Send History (3/4) | Unsubscribed Users List & Footer (4/4) |
| :---: | :---: |
| ![Announcements History](docs/screenshots/17-admin-announcements-03.png) | ![Unsubscribed Users List](docs/screenshots/17-admin-announcements-04.png) |

---

## 🛠 Made By  
- [@Prakashsaw](https://github.com/Prakashsaw)  

---

## 📝 License & Agreement  

### **License**  
This project is licensed under the **MIT License**.  
You are free to use, modify, and distribute this software as long as you include the original license.

### **Usage Agreement**  
By using this software, you agree to the following:  
- You will not use this project for any **illegal or unethical** activities.  
- If modified and redistributed, proper credit must be given to the original creator.  
- The software is provided **"as-is"**, without any guarantees of functionality or security.  

---

### **🌟 If you like this project, don't forget to star the repo!** ⭐  
