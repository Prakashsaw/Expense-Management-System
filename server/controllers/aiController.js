const moment = require("moment");
const AiUsageModel = require("../models/aiUsageModel");
const userCategoryModel = require("../models/userCategoryModel");
const {
  getAiProviderStatus,
  parseSmartTransactionText,
  validateReceiptImage,
  parseReceiptImage,
} = require("../services/aiService");

const getMonthlyLimit = () =>
  Math.max(1, parseInt(process.env.AI_MONTHLY_SMART_ENTRY_LIMIT, 10) || 50);

const getMonthlyOcrLimit = () =>
  Math.max(1, parseInt(process.env.AI_MONTHLY_OCR_LIMIT, 10) || 20);

const MINUTE_RATE_LIMIT = 15;
const OCR_MINUTE_RATE_LIMIT = 8;
const perMinuteHits = new Map();
const perMinuteOcrHits = new Map();

// Fallback default ExpensePro category list merged with user's active custom categories
const DEFAULT_CATEGORIES = [
  { name: "Income in Salary", type: "Income" },
  { name: "Income in Freelance", type: "Income" },
  { name: "Income in Business", type: "Income" },
  { name: "Income in Investment", type: "Income" },
  { name: "Income in Other", type: "Income" },
  { name: "Expense in Food", type: "Expense" },
  { name: "Expense in Groceries", type: "Expense" },
  { name: "Expense in Transport", type: "Expense" },
  { name: "Expense in Bills", type: "Expense" },
  { name: "Expense in Rent", type: "Expense" },
  { name: "Expense in Shopping", type: "Expense" },
  { name: "Expense in Medical", type: "Expense" },
  { name: "Expense in Education", type: "Expense" },
  { name: "Expense in Entertainment", type: "Expense" },
  { name: "Expense in Travel", type: "Expense" },
  { name: "Expense in Other", type: "Expense" },
];

const getMonthKey = () => moment().utcOffset("+05:30").format("YYYY-MM");

const checkRateLimit = (userId, bucket = perMinuteHits, maxPerMin = MINUTE_RATE_LIMIT) => {
  const now = Date.now();
  const recent = (bucket.get(userId) || []).filter((ts) => now - ts < 60 * 1000);
  if (recent.length >= maxPerMin) return false;
  recent.push(now);
  bucket.set(userId, recent);
  return true;
};

/**
 * GET /api/v1/ai/status
 * Returns active provider type (NEVER keys!), model name, and user's remaining monthly quota.
 */
const getAiStatus = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const monthKey = getMonthKey();
    const limit = getMonthlyLimit();
    const ocrLimit = getMonthlyOcrLimit();
    const providerStatus = getAiProviderStatus();
    const usage = await AiUsageModel.findOne({ expenseAppUserId: userId, monthKey }).lean();
    const used = usage?.smartEntryCount || 0;
    const ocrUsed = usage?.ocrCount || 0;

    return res.status(200).json({
      status: "success",
      // White-labeled mode only — never expose internal LLM vendor/model names to end users
      mode: providerStatus.activeProvider === "fallback" ? "smart_fallback" : "ai",
      visionReady: providerStatus.activeProvider !== "fallback",
      quota: {
        monthKey,
        used,
        limit,
        remaining: Math.max(0, limit - used),
      },
      ocrQuota: {
        monthKey,
        used: ocrUsed,
        limit: ocrLimit,
        remaining: Math.max(0, ocrLimit - ocrUsed),
      },
    });
  } catch (error) {
    console.error("[getAiStatus] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to check AI Smart Entry status.",
    });
  }
};

/**
 * POST /api/v1/ai/smart-entry
 * Parses natural-language expense/income text into a validated draft preview.
 * NEVER writes to the transactions ledger — user always reviews & confirms!
 */
const parseSmartEntry = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const rawText = String(req.body?.text || "").trim();
    const clientCategories = Array.isArray(req.body?.categories) ? req.body.categories : [];

    if (rawText.length < 3) {
      return res.status(400).json({
        status: "failed",
        message: "Please enter a short description like \"Paid 320 for Blinkit groceries yesterday\".",
      });
    }
    if (rawText.length > 280) {
      return res.status(400).json({
        status: "failed",
        message: "Input text is too long (maximum 280 characters).",
      });
    }
    if (!checkRateLimit(userId)) {
      return res.status(429).json({
        status: "failed",
        message: "You're sending Smart Entries too fast. Please wait a moment.",
      });
    }

    const monthKey = getMonthKey();
    const limit = getMonthlyLimit();
    const existingUsage = await AiUsageModel.findOne({ expenseAppUserId: userId, monthKey }).lean();
    const used = existingUsage?.smartEntryCount || 0;

    // Enforce monthly quota strictly for external LLM calls
    const providerStatus = getAiProviderStatus();
    if (providerStatus.activeProvider !== "fallback" && used >= limit) {
      return res.status(429).json({
        status: "failed",
        code: "AI_QUOTA_EXCEEDED",
        message: `Monthly ExpensePro AI limit reached (${limit}/${limit}). Upgrade soon for unlimited AI entries, or add transactions manually.`,
        quota: {
          monthKey,
          used,
          limit,
          remaining: 0,
        },
      });
    }

    // Build merged category allowlist (user's DB custom categories + client-provided + defaults)
    const dbCategories = await userCategoryModel
      .find({ expenseAppUserId: userId, isActive: true })
      .select("name type")
      .lean();

    const mergedMap = new Map();
    for (const c of [...dbCategories, ...clientCategories, ...DEFAULT_CATEGORIES]) {
      const name = String(c?.name || "").trim();
      if (!name) continue;
      if (!mergedMap.has(name)) {
        mergedMap.set(name, {
          name: name.slice(0, 60),
          type: ["Income", "Expense", "Both"].includes(c?.type) ? c.type : "Both",
        });
      }
    }
    const categories = Array.from(mergedMap.values());
    const defaultCurrency = req.user?.preferredCurrency || "INR";
    const todayStr = moment().utcOffset("+05:30").format("YYYY-MM-DD");

    const result = await parseSmartTransactionText({
      text: rawText,
      categories,
      defaultCurrency,
      todayStr,
    });

    // Record usage atomically (do not burn paid LLM quota when offline fallback ran)
    const incFields = result.usedFallback
      ? { fallbackCount: 1 }
      : { smartEntryCount: 1 };

    const updatedUsage = await AiUsageModel.findOneAndUpdate(
      { expenseAppUserId: userId, monthKey },
      {
        $inc: incFields,
        $set: { lastProviderUsed: result.provider },
      },
      { upsert: true, new: true }
    ).lean();

    const newUsed = updatedUsage?.smartEntryCount || 0;

    return res.status(200).json({
      status: "success",
      draft: result.draft,
      // White-labeled mode only — never leak internal LLM provider/model names to end users
      mode: result.usedFallback ? "smart_fallback" : "ai",
      usedFallback: result.usedFallback,
      fallbackReason: result.fallbackReason || null,
      quota: {
        monthKey,
        used: newUsed,
        limit,
        remaining: Math.max(0, limit - newUsed),
      },
    });
  } catch (error) {
    console.error("[parseSmartEntry] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Could not parse your transaction entry. Please enter manually.",
    });
  }
};

/**
 * POST /api/v1/ai/receipt-scan
 * In-memory Vision OCR for receipts/invoices (JPEG/PNG/WebP <= 4 MB decoded).
 * Extracts merchant, date, currency, tax, discount, total, category & line items.
 * NEVER stores the image or writes directly to the transactions ledger!
 */
const scanReceipt = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { imageBase64, mimeType, categories: clientCategories = [] } = req.body || {};

    if (!checkRateLimit(userId, perMinuteOcrHits, OCR_MINUTE_RATE_LIMIT)) {
      return res.status(429).json({
        status: "failed",
        message: "Too many receipt scans right now. Please wait a minute and try again.",
      });
    }

    const validation = validateReceiptImage({ base64: imageBase64, mimeType });
    if (!validation.ok) {
      return res.status(400).json({
        status: "failed",
        message: validation.message,
      });
    }

    const providerStatus = getAiProviderStatus();
    if (providerStatus.activeProvider === "fallback") {
      return res.status(503).json({
        status: "failed",
        code: "AI_VISION_UNAVAILABLE",
        message: "Receipt scanning is temporarily unavailable. Please enter details manually.",
      });
    }

    const monthKey = getMonthKey();
    const ocrLimit = getMonthlyOcrLimit();
    const existingUsage = await AiUsageModel.findOne({ expenseAppUserId: userId, monthKey }).lean();
    const used = existingUsage?.ocrCount || 0;

    if (used >= ocrLimit) {
      return res.status(429).json({
        status: "failed",
        code: "AI_OCR_QUOTA_EXCEEDED",
        message: `Monthly receipt scan limit reached (${ocrLimit}/${ocrLimit}). Upgrade soon for unlimited scans, or enter manually.`,
        ocrQuota: {
          monthKey,
          used,
          limit: ocrLimit,
          remaining: 0,
        },
      });
    }

    const dbCategories = await userCategoryModel
      .find({ expenseAppUserId: userId, isActive: true })
      .select("name type")
      .lean();

    const mergedMap = new Map();
    for (const c of [...dbCategories, ...(Array.isArray(clientCategories) ? clientCategories : []), ...DEFAULT_CATEGORIES]) {
      const name = String(c?.name || "").trim();
      if (!name) continue;
      if (!mergedMap.has(name)) {
        mergedMap.set(name, {
          name: name.slice(0, 60),
          type: ["Income", "Expense", "Both"].includes(c?.type) ? c.type : "Both",
        });
      }
    }

    const defaultCurrency = req.user?.preferredCurrency || "INR";
    const todayStr = moment().utcOffset("+05:30").format("YYYY-MM-DD");

    const result = await parseReceiptImage({
      base64: validation.base64,
      mimeType: validation.mimeType,
      categories: Array.from(mergedMap.values()),
      defaultCurrency,
      todayStr,
    });

    const updatedUsage = await AiUsageModel.findOneAndUpdate(
      { expenseAppUserId: userId, monthKey },
      {
        $inc: { ocrCount: 1 },
        $set: { lastProviderUsed: result.provider },
      },
      { upsert: true, new: true }
    ).lean();

    const newUsed = updatedUsage?.ocrCount || 0;

    return res.status(200).json({
      status: "success",
      draft: result.draft,
      // White-labeled mode only — never expose vendor/model names to end users
      mode: "ai",
      ocrQuota: {
        monthKey,
        used: newUsed,
        limit: ocrLimit,
        remaining: Math.max(0, ocrLimit - newUsed),
      },
    });
  } catch (error) {
    const statusCode = error?.response?.status;
    console.error("[scanReceipt] Error:", statusCode || error.message);
    if (statusCode === 429) {
      return res.status(429).json({
        status: "failed",
        message: "ExpensePro AI is busy right now. Please try scanning again in a moment.",
      });
    }
    return res.status(500).json({
      status: "failed",
      message: "Could not read that receipt clearly. Try a brighter photo or enter details manually.",
    });
  }
};

module.exports = {
  getAiStatus,
  parseSmartEntry,
  scanReceipt,
};
