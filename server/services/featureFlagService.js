const AppConfigModel = require("../models/appConfigModel");

const FLAGS_CONFIG_KEY = "platform_feature_flags";
const CACHE_TTL_MS = 30 * 1000;

/**
 * Default feature flags match current live ExpensePro behavior (zero breaking changes).
 * Phase 2/3 AI & Bot flags start disabled until external API keys/webhooks are configured.
 */
const DEFAULT_FLAGS = {
  allowNewRegistrations: true,
  maintenanceMode: false,
  maintenanceBannerText: "",
  enableGroupExpenses: true,
  enableMfTracker: true,
  enableWebPush: true,
  enableProductAnnouncements: true,
  enableAiSmartEntry: false,
  enableAiReceiptOcr: false,
  enableAiCategorizer: true,
  enableAskExpensePro: true,
  enableBankPdfParser: true,
  enableWhatsAppBot: false,
};

const FLAG_DEFINITIONS = [
  {
    key: "allowNewRegistrations",
    label: "Allow New User Registrations",
    category: "Access",
    risk: "high",
    description: "Disable temporarily during spam waves or migrations to pause new signups.",
  },
  {
    key: "maintenanceMode",
    label: "Maintenance Banner Mode",
    category: "Operations",
    risk: "high",
    description: "Displays a site-wide maintenance notice banner to users across ExpensePro.",
  },
  {
    key: "maintenanceBannerText",
    label: "Maintenance Banner Message",
    category: "Operations",
    type: "text",
    description: "Short user-facing message shown while Maintenance Banner Mode is enabled.",
  },
  {
    key: "enableGroupExpenses",
    label: "Group Expenses & UPI Settle-Up",
    category: "Modules",
    risk: "medium",
    description: "Pauses all Group Expenses APIs (503) and shows a paused notice screen to users.",
  },
  {
    key: "enableMfTracker",
    label: "Mutual Funds & SIP Tracker (MFapi.in)",
    category: "Modules",
    risk: "low",
    description: "Pauses MF tracker APIs (503) and shows a paused notice screen to users.",
  },
  {
    key: "enableWebPush",
    label: "Web Push Notifications (VAPID)",
    category: "Modules",
    risk: "low",
    description: "Stops sending browser/lock-screen pushes and pauses new subscriptions/tests.",
  },
  {
    key: "enableProductAnnouncements",
    label: "Product Update Announcements",
    category: "Operations",
    risk: "medium",
    description: "Master kill-switch blocking both batch and selected announcement email sends.",
  },
  {
    key: "enableAiSmartEntry",
    label: "AI Smart Entry (Text & Voice)",
    category: "Phase 2 AI",
    risk: "medium",
    description: "Controls natural-language & voice expense auto-fill (supports Gemini, Claude, OpenAI, or offline regex fallback).",
  },
  {
    key: "enableAiReceiptOcr",
    label: "AI Receipt OCR Scanner",
    category: "Phase 2 AI",
    risk: "medium",
    description: "Controls receipt photo OCR scanning & Group Expense itemized bill splitting (in-memory only, zero image storage).",
  },
  {
    key: "enableAiCategorizer",
    label: "AI Auto-Categorization & UPI Cleaner",
    category: "Phase 2 AI",
    risk: "low",
    description: "Cleans messy UPI/bank strings & auto-categorizes imports using local dictionary, learned rules, and ExpensePro AI.",
  },
  {
    key: "enableAskExpensePro",
    label: "Ask ExpensePro (Read-Only Chat)",
    category: "Phase 2 AI",
    risk: "low",
    description: "Read-only personal finance chat answering questions using whitelisted MongoDB aggregations (never modifies ledger).",
  },
  {
    key: "enableBankPdfParser",
    label: "Bank Statement PDF Auto-Parser",
    category: "Phase 2 AI",
    risk: "medium",
    description: "Parses HDFC, SBI, ICICI, Axis & Kotak PDF statements (including password-protected PDFs) strictly in memory with duplicate detection.",
  },
  {
    key: "enableWhatsAppBot",
    label: "WhatsApp Expense Bot (Phase 3 Ready)",
    category: "Phase 3 Bot",
    risk: "medium",
    description: "Reserved toggle for inbound Meta WhatsApp webhook expense logging.",
  },
];

let cache = {
  value: null,
  expiresAt: 0,
};

const normalizeFlags = (raw = {}) => {
  const clean = { ...DEFAULT_FLAGS };
  for (const key of Object.keys(DEFAULT_FLAGS)) {
    if (key === "maintenanceBannerText") {
      if (typeof raw[key] === "string") {
        clean[key] = raw[key].trim().slice(0, 220);
      }
    } else if (typeof raw[key] === "boolean") {
      clean[key] = raw[key];
    }
  }
  return clean;
};

const getFeatureFlags = async (forceRefresh = false) => {
  if (!forceRefresh && cache.value && Date.now() < cache.expiresAt) {
    return cache.value;
  }
  try {
    const doc = await AppConfigModel.findOne({ key: FLAGS_CONFIG_KEY }).lean();
    const merged = normalizeFlags(doc?.value || {});
    cache = { value: merged, expiresAt: Date.now() + CACHE_TTL_MS };
    return merged;
  } catch (err) {
    console.error("[FeatureFlags] Failed to load flags, using safe defaults:", err.message);
    return { ...DEFAULT_FLAGS };
  }
};

const updateFeatureFlags = async (patch = {}, updatedByEmail = "") => {
  const before = await getFeatureFlags(true);
  const candidate = { ...before };
  const changed = {};

  for (const key of Object.keys(DEFAULT_FLAGS)) {
    if (!(key in patch)) continue;
    if (key === "maintenanceBannerText") {
      const nextText = typeof patch[key] === "string" ? patch[key].trim().slice(0, 220) : "";
      if (nextText !== before[key]) {
        candidate[key] = nextText;
        changed[key] = { before: before[key], after: nextText };
      }
    } else if (typeof patch[key] === "boolean" && patch[key] !== before[key]) {
      candidate[key] = patch[key];
      changed[key] = { before: before[key], after: patch[key] };
    }
  }

  await AppConfigModel.findOneAndUpdate(
    { key: FLAGS_CONFIG_KEY },
    {
      $set: {
        value: {
          ...candidate,
          updatedAt: new Date().toISOString(),
          updatedBy: updatedByEmail || "super_admin",
        },
      },
    },
    { upsert: true, new: true }
  );

  cache = { value: candidate, expiresAt: Date.now() + CACHE_TTL_MS };
  return { flags: candidate, changed };
};

const invalidateFlagCache = () => {
  cache = { value: null, expiresAt: 0 };
};

module.exports = {
  DEFAULT_FLAGS,
  FLAG_DEFINITIONS,
  getFeatureFlags,
  updateFeatureFlags,
  invalidateFlagCache,
};
