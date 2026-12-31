const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const dotenv = require("dotenv");
const colors = require("colors");
// const session = require("express-session");
const passport = require("./controllers/auth.googleAuth")
const GoogleAuthRoutes = require("./routes/googleAuthRoutes");

const connectDb = require("./config/connectDb");
// config dot env file
dotenv.config();

//databse call
connectDb();

//rest object
const app = express();

//middlewares
app.use(morgan("dev"));
const defaultJsonParser = express.json();
app.use((req, res, next) => {
  // Receipt OCR applies its own scoped 6mb JSON cap; Bank PDF Parser applies 10mb cap inside aiRoutes.js
  if (req.path === "/api/v1/ai/receipt-scan" || req.path === "/api/v1/ai/bank-statement-parse") return next();
  return defaultJsonParser(req, res, next);
});

// Configurable CORS allowlist (set CORS_ORIGINS comma-separated in production)
const defaultAllowedOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://expense-management-system-prakash.netlify.app",
];
const envAllowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean)
  : [];
const allowedOrigins = [...new Set([...defaultAllowedOrigins, ...envAllowedOrigins])];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (curl, mobile apps, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
app.set("trust proxy", 1);

//routes
// Google Auth Routes
app.use(passport.initialize());
app.use("/auth", GoogleAuthRoutes);

//user routes
app.use("/api/v1/users", require("./routes/userRoute"));
//transections routes
app.use("/api/v1/transections", require("./routes/transectionRoutes"));

// user information/help routes
app.use("/api/v1/user-information", require("./routes/userInfoRoutes"));

// category routes
app.use("/api/v1/categories", require("./routes/categoryRoutes"));

// budget routes
app.use("/api/v1/budgets", require("./routes/budgetRoutes"));

// bill reminder routes
app.use("/api/v1/bills", require("./routes/billReminderRoutes"));

// group expense routes
app.use("/api/v1/groups", require("./routes/groupRoutes"));

// financial savings goals routes
app.use("/api/v1/goals", require("./routes/goalRoutes"));

// recurring transactions & auto-subscriptions routes
app.use("/api/v1/recurring", require("./routes/recurringRoutes"));

// rule-based duplicate & subscription smart insights routes
app.use("/api/v1/insights", require("./routes/insightsRoutes"));

// free daily FX rates & multi-currency converter routes (Frankfurter ECB)
app.use("/api/v1/currency", require("./routes/currencyRoutes"));

// Web Push Notifications (VAPID — zero Firebase cost)
app.use("/api/v1/push", require("./routes/pushRoutes"));

// Accounts / Wallets, Internal Transfers & Net Worth routes
app.use("/api/v1/accounts", require("./routes/accountRoutes"));

// Debt, EMI & Loan Payoff Planner routes (Snowball vs. Avalanche)
app.use("/api/v1/debts", require("./routes/debtRoutes"));

// Live India Mutual Fund / SIP NAV Tracker routes (MFapi.in — 24h Mongo cache)
app.use("/api/v1/investments", require("./routes/investmentRoutes"));

// Provider-agnostic AI Smart Entry routes (Gemini / Claude / OpenAI / regex fallback)
app.use("/api/v1/ai", require("./routes/aiRoutes"));

// Public visitor announcement/newsletter subscription routes
app.use("/api/v1/newsletter", require("./routes/newsletterRoutes"));

// admin routes
app.use("/api/v1/admin", require("./routes/adminRoutes"));

// Public non-sensitive runtime feature flags (maintenance banner, signup toggle)
const { getPublicFeatureFlags } = require("./controllers/adminOpsController");
app.get("/api/v1/config/public-flags", getPublicFeatureFlags);

//port
const PORT = process.env.PORT || 8000;

// For backend keep-alive health check route
app.get("/health", (req, res) => {
  console.log("HEALTH CHECK HIT at: ", new Date().toISOString());
  res.status(200).json({ status: "OK", timestamp: new Date().toISOString() });
});

//it is a test route just to see our server is working
app.get("/", (req, res) => {
  return res.send(`<div style = "background:green;padding:100px;"><h2>Welcome to Expense Management System Backend Server URL...</h2>
    <p>Below are the some examples of supported routes...</p>
        <div><ul>
            <h3>User Route</h3>
            <li>Register User - /api/v1/users/register</li>
            <li>Login User - /api/v1/users/login</li>
            <h3>Transection Route</h3>
            <li>Transaction Route - /api/v1/transections</li>
            <li>Many more...</li>
        </ul></div>
    </div>`);
});

// Initialize bill reminder scheduler
const { initializeBillReminderScheduler } = require("./services/billReminderScheduler");
initializeBillReminderScheduler();

// Initialize 7-day account deletion & daily reminder scheduler (09:00 AM IST)
const { initializeAccountDeletionScheduler } = require("./services/accountDeletionScheduler");
initializeAccountDeletionScheduler();

// Initialize hourly recurring transactions & auto-subscriptions scheduler (:15 past each hour)
const { initializeRecurringScheduler } = require("./services/recurringTransactionScheduler");
initializeRecurringScheduler();

//listen server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
