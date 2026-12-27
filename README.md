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
- **JWT + Refresh Tokens:** Silent token refresh interceptor with automatic retry and session-expiry handling.
- **Password Recovery:** Forgot password & email-based reset flow.
- **Terms & Privacy Consent:** Mandatory acceptance enforced on signup and persisted in MongoDB (updated for **DPDP Act 2023**).
- **Phone Verification & Country Codes:** Reusable country-code selector (default `IN +91`) with Fast2SMS OTP verification and **60-second resend cooldown** (`HTTP 429`).

### **2. Personal Finance & Analytics**
- **Unified Overview Dashboard:** Live KPI cards (Net Balance, Income, Expense, Savings Rate), cashflow chart, upcoming bills, budget watch, recent transactions, and group snapshot.
- **Transaction Ledger:** Add, edit, delete (non-destructive confirmation modal), categorize, filter by period/type/date range, and run **Advanced Multi-Filter Search**.
- **Bulk Import & Exports:** Import transactions from **CSV/Excel**, export filtered records to **Excel (`.xlsx`)**, and generate printable **PDF Reports**.
- **Interactive Analytics:** Responsive **Recharts** visualizations (Income vs. Expense bar charts, category breakdown donut charts, and spending insights).
- **Budgets & Spend Alerts:** Track monthly/category limits with progress bars and over-budget/threshold alerts.
- **Savings Goals Tracker:** Create milestones, allocate funds, and track progress toward targets.
- **Automated Bill Reminders:** Hourly scheduled job emailing reminders **7 days, 1 day, and on due date** (supports both Email & Google OAuth users).
- **Custom Categories:** Create, customize (icons & colors), and manage personal income/expense categories.

### **3. Shared Group Expenses**
- Create groups (`Family`, `Roommates`, `Travel`, `Friends`, `Other`), invite members via email, split expenses (`Equal`, `Custom`, `Percentage`, `Exact`), and track settlements.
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
  - Inline **Edit Name** & **Edit Phone + OTP** inside the enhanced **Admin Profile** modal (with hero identity banner) and integrated **Logout** dropdown menu.
  - Responsive mobile hamburger drawer and slim obsidian utility footer (`System Operational`, `v2.0`, scroll-to-top).

### **6. Modern UI/UX & Public Experience**
- **Nordic Trust Design System:** Clean slate neutrals, Trust Blue accents, Emerald/Crimson/Amber financial states, **`Inter`** font, and **`tabular-nums`** currency alignment.
- **Seamless Light & Dark Mode:** Layered obsidian dark surfaces (`#0B0E13` → `#11151C` → `#171C24`) with unified rounded-square theme toggle (`34×34`), consistent `( 👤 Name ⌄ )` profile pills, and accessible contrast across buttons, alerts, modals, dropdowns, and empty states.
- **Responsive Shell:** Sticky collapsible **Sidebar** with floating `< / >` edge toggle, mobile drawer, frosted glass adaptive **Header**, and full-width 5-column **Footer** (including **Socials** & Back-to-Top).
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
- **SMS OTP:** Fast2SMS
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

# SMS OTP (India +91 via Fast2SMS)
FAST2SMS_API_KEY=
```

Create **`client/.env`**:
```env
REACT_APP_SERVER_URL=http://localhost:8000
```

> **Note:** On **Netlify**, set `REACT_APP_SERVER_URL` to your deployed Render backend URL (and `CI=false` if desired). On **Render**, set `SUPER_ADMIN_EMAILS` and `TOTP_ENCRYPTION_KEY` (keep a backup in your password manager — losing it invalidates encrypted TOTP secrets), and use **`npm install`** as the Build Command. The legacy `ALLOWED_ADMIN_EMAILS` variable is no longer used. Node `>=20.19.0` is pinned via `server/.node-version` and `server/package.json`.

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
│       ├── components/      # Layout (Sidebar, Header, Header1, Footer), Analytics, common (ThemeToggle, ProfileCircleIcon)
│       ├── contexts/        # ThemeContext (Light / Dark Mode)
│       ├── data/            # faqData.js (18 curated FAQs)
│       ├── hooks/           # useApi, useAuth, useCategories
│       ├── pages/           # Dashboard, Transactions, Budgets, Goals, Bills, Groups, Profile, FAQ, Unsubscribe, Admin (2FA, Announcements, Selected Email), Auth, Legal
│       ├── styles/          # AuthPages, HomeHeader, legacy page styles
│       └── utils/           # baseURL, axiosInterceptor, formatters (USD compact), exportPdfReport, categoryIcons
└── server/                  # Express + MongoDB backend (Render, Node >=20.19.0)
    ├── config/              # DB connection, partial index & SUPER_ADMIN bootstrap
    ├── controllers/         # Users, Admin, AdminTwoFactor, Announcements, Transactions, Budgets, Goals, Bills, Categories, Groups, Deletion
    ├── middleware/          # userAuth, adminAuth (+ checkSuperAdmin, rejects ADMIN_2FA challenge JWTs)
    ├── models/              # Mongoose schemas & TTL indexes (incl. adminloginotps & productannouncement*)
    ├── routes/              # REST API routes (/api/v1/*)
    ├── services/            # Brevo email, billReminderScheduler, accountDeletionScheduler
    └── utils/               # Email templates, totpUtils (AES-256-GCM), unsubscribeToken (HMAC), phoneUtils
```

---

## 📸 Screenshots  

### **Authentication & User Management**  
| Feature | Screenshot |
|---------|-----------|
| **Homepage** | ![Home Page](client/src/Images/1-home-page.png) |
| **User Sign Up** | ![Sign Up](client/src/Images/3-signup.png) |
| **User Lofin** | ![Login Page](client/src/Images/2-login.png) |
| **Forgot Password** | ![Forgot Password](client/src/Images/14-forgot-password.png) |
| **User Profile Menu** | ![User Profile Menu](client/src/Images/11-see-menu-for-user-profile.png) | 
| **Update User Profile** | ![Update Profile](client/src/Images/12-update-profile.png) |
| **Change User Password** | ![Change Password](client/src/Images/13-change-password.png) |

### **Expense Management**
| Feature | Screenshot |
|---------|-----------|  
| **Expense Home Page** | ![Expense Homepage](client/src/Images/5-expense-homepage.png) |
| **Add Expense** | ![Add Expense](client/src/Images/6-add-expense.png) | 
| **Filter Expense** | ![Filter Expenses](client/src/Images/7-filter-expense.png) |
| **Edit and Update Expense** | ![Update Expense](client/src/Images/8-update-expense.png)  
| **Delete Expense Warning** | ![Delete Expense Warning](client/src/Images/10-delete-warning.png) |  
| **Expense Analytics** | ![Expense Analytics](client/src/Images/9-expense-amalytics.png) |

### **Contact Us**  
| Feature | Screenshot |
|---------|-----------|
| **Contact Us** | ![Contact Us](client/src/Images/4-contact-us.png) |
| **Copy Right** | ![Copy Right Footer](client/src/Images/15-copy-right.png) |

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
