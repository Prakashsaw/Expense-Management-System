const mongoose = require("mongoose");
const AdminAuditLogModel = require("../models/adminAuditLogModel");
const AdminRefreshTokenModel = require("../models/adminRefreshTokenModel");
const adminModel = require("../models/adminModel");
const userModel = require("../models/userModel");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const refreshTokenModel = require("../models/refreshTokenModel");
const transectionModel = require("../models/transectionModel");
const accountModel = require("../models/accountModel");
const budgetModel = require("../models/budgetModel");
const billReminderModel = require("../models/billReminderModel");
const financialGoalModel = require("../models/financialGoalModel");
const RecurringRuleModel = require("../models/recurringRuleModel");
const expenseGroupModel = require("../models/expenseGroupModel");
const DebtModel = require("../models/debtModel");
const InvestmentHoldingModel = require("../models/investmentHoldingModel");
const PushSubscriptionModel = require("../models/pushSubscriptionModel");
const AccountDeletionRequestModel = require("../models/accountDeletionRequestModel");
const ContactUsMessageModel = require("../models/contactUsMessageModel");
const ProductAnnouncementLogModel = require("../models/productAnnouncementLogModel");
const FxRateCacheModel = require("../models/fxRateCacheModel");
const MfNavCacheModel = require("../models/mfNavCacheModel");
const UserDailyActivityModel = require("../models/userDailyActivityModel");
const { logAdminAction, toSafeCsvCell } = require("../services/auditLogService");
const {
  toIstDayKey,
  listDayKeysInRange,
  istDayRangeToUtcBounds,
} = require("../services/activityTrackerService");
const { getSchedulerHeartbeats } = require("../services/schedulerHealthStore");
const {
  FLAG_DEFINITIONS,
  getFeatureFlags,
  updateFeatureFlags,
} = require("../services/featureFlagService");
const { getAiProviderStatus } = require("../services/aiService");
const { getFxRates } = require("../services/fxRateService");

// Range-keyed in-memory caches & rate-limit guards for Atlas M0 protection
const platformMetricsCacheMap = new Map();
const PLATFORM_METRICS_TTL_MS = 30 * 1000;
const MAX_METRICS_CACHE_KEYS = 20;
let lastManualFxRefreshAt = 0;
const auditExportHits = new Map();

const clearPlatformMetricsCache = () => {
  platformMetricsCacheMap.clear();
};

const DAY_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const resolveMetricsDateRange = (query = {}) => {
  const todayKey = toIstDayKey();
  const defaultFrom = toIstDayKey(Date.now() - 29 * 24 * 60 * 60 * 1000);

  let from = typeof query.from === "string" && DAY_KEY_REGEX.test(query.from) ? query.from : defaultFrom;
  let to = typeof query.to === "string" && DAY_KEY_REGEX.test(query.to) ? query.to : todayKey;

  if (to > todayKey) to = todayKey;
  if (from > to) {
    const swap = from;
    from = to;
    to = swap;
  }

  let dayKeys = listDayKeysInRange(from, to);
  if (dayKeys.length === 0) {
    from = defaultFrom;
    to = todayKey;
    dayKeys = listDayKeysInRange(from, to);
  }
  // Cap maximum query window to 366 days for Atlas M0 safety
  if (dayKeys.length > 366) {
    dayKeys = dayKeys.slice(dayKeys.length - 366);
    from = dayKeys[0];
  }

  const { startUtc, endUtc } = istDayRangeToUtcBounds(from, to);
  return { from, to, days: dayKeys.length, dayKeys, startUtc, endUtc, todayKey };
};

const maskPhone = (phone = "") => {
  const s = String(phone || "").trim();
  if (!s || s === "Not Provided") return "Not Provided";
  if (s.length <= 4) return "••••";
  return `${"•".repeat(Math.max(2, s.length - 4))}${s.slice(-4)}`;
};

const summarizeUserAgent = (ua = "") => {
  const s = String(ua || "");
  if (!s) return "Unknown device";
  const browser = /Edg/i.test(s)
    ? "Edge"
    : /Chrome/i.test(s)
    ? "Chrome"
    : /Firefox/i.test(s)
    ? "Firefox"
    : /Safari/i.test(s)
    ? "Safari"
    : "Browser";
  const os = /Windows/i.test(s)
    ? "Windows"
    : /Android/i.test(s)
    ? "Android"
    : /iPhone|iPad|iOS/i.test(s)
    ? "iOS"
    : /Mac OS/i.test(s)
    ? "macOS"
    : /Linux/i.test(s)
    ? "Linux"
    : "Device";
  return `${browser} on ${os}`;
};

const maskIp = (ip = "") => {
  const s = String(ip || "").trim();
  if (!s) return "—";
  if (s === "::1" || s === "127.0.0.1") return s;
  const parts = s.split(".");
  if (parts.length === 4) return `${parts[0]}.${parts[1]}.x.x`;
  return s.slice(0, 14) + "…";
};

const buildAuditQuery = (req) => {
  const query = {};
  const isSuper = req.admin?.role === "SUPER_ADMIN";

  // Standard admins can ONLY inspect their own audit trail
  if (!isSuper) {
    query.actorId = req.admin.adminId;
  } else if (req.query.actorEmail) {
    const escaped = String(req.query.actorEmail)
      .trim()
      .slice(0, 120)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.actorEmail = { $regex: escaped, $options: "i" };
  }

  if (req.query.action && req.query.action !== "ALL") {
    query.action = String(req.query.action).trim().slice(0, 80);
  }
  if (req.query.targetType && req.query.targetType !== "ALL") {
    query.targetType = String(req.query.targetType).trim().slice(0, 40);
  }
  if (req.query.status && ["SUCCESS", "FAILURE"].includes(String(req.query.status))) {
    query.status = String(req.query.status);
  }
  if (req.query.from || req.query.to) {
    query.createdAt = {};
    if (req.query.from) {
      const d = new Date(req.query.from);
      if (!Number.isNaN(d.getTime())) query.createdAt.$gte = d;
    }
    if (req.query.to) {
      const d = new Date(req.query.to);
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999);
        query.createdAt.$lte = d;
      }
    }
    if (Object.keys(query.createdAt).length === 0) delete query.createdAt;
  }

  return query;
};

// ============================================================
// A1 — IMMUTABLE ADMIN AUDIT LOGS
// ============================================================
const getAuditLogs = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const query = buildAuditQuery(req);

    const [logs, total, distinctActions] = await Promise.all([
      AdminAuditLogModel.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AdminAuditLogModel.countDocuments(query),
      AdminAuditLogModel.distinct("action", req.admin.role === "SUPER_ADMIN" ? {} : { actorId: req.admin.adminId }),
    ]);

    return res.status(200).json({
      status: "success",
      logs,
      actions: distinctActions.sort(),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      scope: req.admin.role === "SUPER_ADMIN" ? "ALL" : "OWN",
    });
  } catch (error) {
    console.error("[getAuditLogs] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch audit logs.",
    });
  }
};

const exportAuditLogsCsv = async (req, res) => {
  try {
    // Rate limit: max 5 CSV exports per minute per admin
    const now = Date.now();
    const key = req.admin.adminId;
    const recent = (auditExportHits.get(key) || []).filter((ts) => now - ts < 60 * 1000);
    if (recent.length >= 5) {
      return res.status(429).json({
        status: "failed",
        message: "Too many CSV exports. Please wait a minute before trying again.",
      });
    }
    recent.push(now);
    auditExportHits.set(key, recent);

    const query = buildAuditQuery(req);
    const logs = await AdminAuditLogModel.find(query)
      .sort({ createdAt: -1 })
      .limit(2000)
      .lean();

    const headers = [
      "Timestamp (ISO)",
      "Actor Name",
      "Actor Email",
      "Role",
      "Action",
      "Target Type",
      "Target ID",
      "Target Label",
      "Status",
      "IP Address",
      "Metadata",
    ];

    const lines = [headers.map(toSafeCsvCell).join(",")];
    for (const row of logs) {
      lines.push(
        [
          row.createdAt ? new Date(row.createdAt).toISOString() : "",
          row.actorName || "",
          row.actorEmail || "",
          row.actorRole || "",
          row.action || "",
          row.targetType || "",
          row.targetId || "",
          row.targetLabel || "",
          row.status || "",
          row.ipAddress || "",
          JSON.stringify(row.metadata || {}),
        ]
          .map(toSafeCsvCell)
          .join(",")
      );
    }

    await logAdminAction({
      req,
      action: "AUDIT_EXPORTED",
      targetType: "audit_log",
      targetLabel: `${logs.length} rows exported`,
      metadata: { rowCount: logs.length, filterAction: req.query.action || "ALL" },
    });

    const filename = `expensepro-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(lines.join("\r\n"));
  } catch (error) {
    console.error("[exportAuditLogsCsv] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to export audit logs.",
    });
  }
};

// ============================================================
// A2 — SYSTEM HEALTH, CRON HEARTBEATS & CACHE MONITOR
// ============================================================
const getSystemHealth = async (req, res) => {
  try {
    const readyState = mongoose.connection.readyState;
    const readyMap = {
      0: "DISCONNECTED",
      1: "CONNECTED",
      2: "CONNECTING",
      3: "DISCONNECTING",
    };

    let dbPingMs = null;
    if (readyState === 1 && mongoose.connection.db) {
      const t0 = Date.now();
      try {
        await mongoose.connection.db.admin().ping();
        dbPingMs = Date.now() - t0;
      } catch {
        dbPingMs = null;
      }
    }

    const mem = process.memoryUsage();
    const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [fxCacheDoc, mfTotal, mfFresh, pushSubCount] = await Promise.all([
      FxRateCacheModel.findOne({ baseCurrency: "INR" }).sort({ updatedAt: -1 }).lean().catch(() => null),
      MfNavCacheModel.countDocuments().catch(() => 0),
      MfNavCacheModel.countDocuments({ fetchedAt: { $gte: staleThreshold } }).catch(() => 0),
      PushSubscriptionModel.countDocuments().catch(() => 0),
    ]);

    const fxUpdatedAt = fxCacheDoc?.fetchedAt || fxCacheDoc?.updatedAt || null;
    const fxAgeHours = fxUpdatedAt
      ? Number(((Date.now() - new Date(fxUpdatedAt).getTime()) / (1000 * 60 * 60)).toFixed(1))
      : null;

    // Strictly BOOLEANS ONLY — never expose secrets, keys, or connection strings!
    const integrations = [
      {
        key: "brevoEmail",
        label: "Brevo Email Service",
        configured: Boolean(process.env.BREVO_API_KEY),
        note: "OTPs, bill alerts, announcements & replies",
      },
      {
        key: "whatsappCloud",
        label: "Meta WhatsApp Cloud API",
        configured: Boolean(
          process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
        ),
        note: "Primary WhatsApp OTP delivery",
      },
      {
        key: "fast2sms",
        label: "Fast2SMS OTP Fallback",
        configured: Boolean(process.env.FAST2SMS_API_KEY),
        note: "India (+91) SMS OTP fallback",
      },
      {
        key: "webPushVapid",
        label: "Web Push (VAPID)",
        configured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
        note: `${pushSubCount} active browser subscription(s)`,
      },
      {
        key: "googleOAuth",
        label: "Google OAuth 2.0",
        configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
        note: "One-click Google Sign-In",
      },
      {
        key: "aiMultiProvider",
        label: "AI Smart Entry Provider",
        configured: getAiProviderStatus().activeProvider !== "fallback",
        note: `Active: ${getAiProviderStatus().activeProvider} (mode: ${getAiProviderStatus().configuredMode})`,
      },
      {
        key: "geminiAi",
        label: "Google Gemini AI",
        configured: getAiProviderStatus().providers.gemini.configured,
        note: `Model: ${getAiProviderStatus().providers.gemini.model}`,
      },
      {
        key: "anthropicAi",
        label: "Anthropic Claude AI",
        configured: getAiProviderStatus().providers.anthropic.configured,
        note: `Model: ${getAiProviderStatus().providers.anthropic.model}`,
      },
      {
        key: "openaiAi",
        label: "OpenAI API",
        configured: getAiProviderStatus().providers.openai.configured,
        note: `Model: ${getAiProviderStatus().providers.openai.model}`,
      },
    ];

    return res.status(200).json({
      status: "success",
      timestamp: new Date().toISOString(),
      runtime: {
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || "development",
        uptimeSeconds: Math.round(process.uptime()),
        memory: {
          heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
          heapTotalMb: Number((mem.heapTotal / (1024 * 1024)).toFixed(1)),
          rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
        },
      },
      database: {
        state: readyMap[readyState] || "UNKNOWN",
        connected: readyState === 1,
        pingMs: dbPingMs,
      },
      schedulers: getSchedulerHeartbeats(),
      caches: {
        fxRates: {
          base: fxCacheDoc?.baseCurrency || "INR",
          rateDate: fxCacheDoc?.sourceDate || null,
          updatedAt: fxUpdatedAt,
          ageHours: fxAgeHours,
          stale: fxAgeHours === null ? true : fxAgeHours > 36,
        },
        mfNav: {
          totalSchemes: mfTotal,
          freshSchemes: mfFresh,
          staleSchemes: Math.max(0, mfTotal - mfFresh),
        },
      },
      integrations,
    });
  } catch (error) {
    console.error("[getSystemHealth] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load system health metrics.",
    });
  }
};

const refreshFxCacheNow = async (req, res) => {
  try {
    if (Date.now() - lastManualFxRefreshAt < 60 * 1000) {
      return res.status(429).json({
        status: "failed",
        message: "FX cache was just refreshed. Please wait 1 minute.",
      });
    }
    lastManualFxRefreshAt = Date.now();

    // Mark existing cache stale so getFxRates fetches fresh ECB rates (keeps fallback if network fails)
    await FxRateCacheModel.updateOne(
      { baseCurrency: "INR" },
      { $set: { fetchedAt: new Date(0) } }
    );
    const result = await getFxRates("INR");

    await logAdminAction({
      req,
      action: "CACHE_REFRESHED",
      targetType: "system",
      targetId: "fx_rates_cache",
      targetLabel: "FX Rates Cache (Frankfurter ECB)",
      metadata: { base: "INR", sourceDate: result?.sourceDate || null, source: result?.source || "" },
    });

    return res.status(200).json({
      status: "success",
      message: "FX rates cache refreshed successfully.",
      data: result,
    });
  } catch (error) {
    console.error("[refreshFxCacheNow] Error:", error);
    await logAdminAction({
      req,
      action: "CACHE_REFRESHED",
      targetType: "system",
      targetId: "fx_rates_cache",
      targetLabel: "FX Rates Cache",
      metadata: { error: error.message },
      status: "FAILURE",
    });
    return res.status(500).json({
      status: "failed",
      message: "Could not refresh FX rates cache.",
    });
  }
};

// ============================================================
// A3 — PLATFORM DAU / WAU / MAU, ADOPTION & CUSTOM DATE-RANGE ANALYTICS
// ============================================================
const getPlatformMetrics = async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "1";
    const range = resolveMetricsDateRange(req.query);
    const cacheKey = `${range.from}:${range.to}`;
    const cachedEntry = platformMetricsCacheMap.get(cacheKey);

    if (!forceRefresh && cachedEntry && Date.now() < cachedEntry.expiresAt) {
      return res.status(200).json({
        status: "success",
        cached: true,
        ...cachedEntry.data,
      });
    }

    const now = new Date();
    const wauFromKey = toIstDayKey(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    const mauFromKey = toIstDayKey(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    const { startUtc: wauStartUtc } = istDayRangeToUtcBounds(wauFromKey, range.todayKey);
    const { startUtc: mauStartUtc } = istDayRangeToUtcBounds(mauFromKey, range.todayKey);
    const { startUtc: todayStartUtc, endUtc: todayEndUtc } = istDayRangeToUtcBounds(
      range.todayKey,
      range.todayKey
    );

    const rangeMatch = { createdAt: { $gte: range.startUtc, $lte: range.endUtc } };
    const istDateGroupExpr = {
      $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" },
    };

    const [
      stdTotal,
      googleTotal,
      stdVerifiedEmail,
      stdVerifiedPhone,
      googleVerifiedPhone,
      stdNewInRange,
      googleNewInRange,
      stdNewInRangeIds,
      googleNewInRangeIds,
      stdNew7d,
      googleNew7d,
      stdNew30d,
      googleNew30d,
      stdSuspended,
      googleSuspended,
      pendingDeletions,
      // Activity telemetry & historical transaction activity union
      dauActivityToday,
      dauTxToday,
      wauActivityIds,
      wauTxIds,
      mauActivityIds,
      mauTxIds,
      rangeActivityRows,
      rangeTxDailyRows,
      stdSignupDailyRows,
      googleSignupDailyRows,
      earliestActivityDoc,
      // Cumulative + in-range module adoption
      txTotal,
      txUsersAll,
      txRangeCount,
      txRangeUsers,
      accTotal,
      accUsersAll,
      accRangeCount,
      accRangeUsers,
      budgetTotal,
      budgetUsersAll,
      budgetRangeCount,
      budgetRangeUsers,
      billTotal,
      billUsersAll,
      billRangeCount,
      billRangeUsers,
      goalTotal,
      goalUsersAll,
      goalRangeCount,
      goalRangeUsers,
      recTotal,
      recUsersAll,
      recRangeCount,
      recRangeUsers,
      grpTotal,
      grpRangeCount,
      debtTotal,
      debtUsersAll,
      debtRangeCount,
      debtRangeUsers,
      mfTotal,
      mfUsersAll,
      mfRangeCount,
      mfRangeUsers,
      pushTotal,
      pushUsersAll,
      pushRangeCount,
      pushRangeUsers,
      openMessages,
      sentAnnInRange,
      stdUnsub,
      googleUnsub,
    ] = await Promise.all([
      userModel.countDocuments(),
      GoogleAuthUserModel.countDocuments(),
      userModel.countDocuments({ isVerified: true }),
      userModel.countDocuments({ isPhoneVerified: true }),
      GoogleAuthUserModel.countDocuments({ isPhoneVerified: true }),
      userModel.countDocuments(rangeMatch),
      GoogleAuthUserModel.countDocuments(rangeMatch),
      userModel.distinct("expenseAppUserId", rangeMatch),
      GoogleAuthUserModel.distinct("expenseAppUserId", rangeMatch),
      userModel.countDocuments({ createdAt: { $gte: wauStartUtc } }),
      GoogleAuthUserModel.countDocuments({ createdAt: { $gte: wauStartUtc } }),
      userModel.countDocuments({ createdAt: { $gte: mauStartUtc } }),
      GoogleAuthUserModel.countDocuments({ createdAt: { $gte: mauStartUtc } }),
      userModel.countDocuments({ isSuspended: true }),
      GoogleAuthUserModel.countDocuments({ isSuspended: true }),
      AccountDeletionRequestModel.countDocuments({ status: "PENDING" }),
      // DAU / WAU / MAU real telemetry + historical transaction activity union
      UserDailyActivityModel.distinct("expenseAppUserId", { dayKey: range.todayKey }).catch(() => []),
      transectionModel.distinct("expenseAppUserId", {
        createdAt: { $gte: todayStartUtc, $lte: todayEndUtc },
      }),
      UserDailyActivityModel.distinct("expenseAppUserId", {
        dayKey: { $gte: wauFromKey, $lte: range.todayKey },
      }).catch(() => []),
      transectionModel.distinct("expenseAppUserId", {
        createdAt: { $gte: wauStartUtc, $lte: todayEndUtc },
      }),
      UserDailyActivityModel.distinct("expenseAppUserId", {
        dayKey: { $gte: mauFromKey, $lte: range.todayKey },
      }).catch(() => []),
      transectionModel.distinct("expenseAppUserId", {
        createdAt: { $gte: mauStartUtc, $lte: todayEndUtc },
      }),
      UserDailyActivityModel.find({
        dayKey: { $gte: range.from, $lte: range.to },
      })
        .select("dayKey expenseAppUserId provider")
        .lean()
        .catch(() => []),
      transectionModel.aggregate([
        { $match: rangeMatch },
        {
          $group: {
            _id: istDateGroupExpr,
            txCount: { $sum: 1 },
            users: { $addToSet: "$expenseAppUserId" },
          },
        },
      ]),
      userModel.aggregate([
        { $match: rangeMatch },
        { $group: { _id: istDateGroupExpr, count: { $sum: 1 } } },
      ]),
      GoogleAuthUserModel.aggregate([
        { $match: rangeMatch },
        { $group: { _id: istDateGroupExpr, count: { $sum: 1 } } },
      ]),
      UserDailyActivityModel.findOne()
        .sort({ dayKey: 1 })
        .select("dayKey")
        .lean()
        .catch(() => null),
      // Module adoption (total & in-range)
      transectionModel.countDocuments(),
      transectionModel.distinct("expenseAppUserId").then((a) => a.length),
      transectionModel.countDocuments(rangeMatch),
      transectionModel.distinct("expenseAppUserId", rangeMatch),
      accountModel.countDocuments(),
      accountModel.distinct("expenseAppUserId").then((a) => a.length),
      accountModel.countDocuments(rangeMatch),
      accountModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      budgetModel.countDocuments(),
      budgetModel.distinct("expenseAppUserId").then((a) => a.length),
      budgetModel.countDocuments(rangeMatch),
      budgetModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      billReminderModel.countDocuments(),
      billReminderModel.distinct("expenseAppUserId").then((a) => a.length),
      billReminderModel.countDocuments(rangeMatch),
      billReminderModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      financialGoalModel.countDocuments(),
      financialGoalModel.distinct("expenseAppUserId").then((a) => a.length),
      financialGoalModel.countDocuments(rangeMatch),
      financialGoalModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      RecurringRuleModel.countDocuments(),
      RecurringRuleModel.distinct("expenseAppUserId").then((a) => a.length),
      RecurringRuleModel.countDocuments(rangeMatch),
      RecurringRuleModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      expenseGroupModel.countDocuments(),
      expenseGroupModel.countDocuments(rangeMatch),
      DebtModel.countDocuments(),
      DebtModel.distinct("expenseAppUserId").then((a) => a.length),
      DebtModel.countDocuments(rangeMatch),
      DebtModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      InvestmentHoldingModel.countDocuments(),
      InvestmentHoldingModel.distinct("expenseAppUserId").then((a) => a.length),
      InvestmentHoldingModel.countDocuments(rangeMatch),
      InvestmentHoldingModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      PushSubscriptionModel.countDocuments(),
      PushSubscriptionModel.distinct("expenseAppUserId").then((a) => a.length),
      PushSubscriptionModel.countDocuments(rangeMatch),
      PushSubscriptionModel.distinct("expenseAppUserId", rangeMatch).then((a) => a.length),
      ContactUsMessageModel.countDocuments({ status: { $in: ["OPEN", "IN_PROGRESS"] } }),
      ProductAnnouncementLogModel.countDocuments({ ...rangeMatch, status: "SENT" }),
      userModel.countDocuments({ productUpdatesUnsubscribed: true }),
      GoogleAuthUserModel.countDocuments({ productUpdatesUnsubscribed: true }),
    ]);

    // Merge real session telemetry with transaction-ledger activity cleanly
    const dauTodaySet = new Set([...dauActivityToday, ...dauTxToday].filter(Boolean));
    const wauSet = new Set([...wauActivityIds, ...wauTxIds].filter(Boolean));
    const mauSet = new Set([...mauActivityIds, ...mauTxIds].filter(Boolean));
    const newInRangeSet = new Set([...stdNewInRangeIds, ...googleNewInRangeIds].filter(Boolean));
    const stdNewSet = new Set(stdNewInRangeIds.filter(Boolean));
    const googleNewSet = new Set(googleNewInRangeIds.filter(Boolean));

    const dailyUsersMap = new Map();
    const dailyTxMap = new Map();
    const activeProviderMap = new Map(); // userId -> "EMAIL" | "GOOGLE"
    const activeInRangeSet = new Set();

    for (const row of rangeActivityRows) {
      if (!row.expenseAppUserId) continue;
      if (!dailyUsersMap.has(row.dayKey)) dailyUsersMap.set(row.dayKey, new Set());
      dailyUsersMap.get(row.dayKey).add(row.expenseAppUserId);
      activeInRangeSet.add(row.expenseAppUserId);
      activeProviderMap.set(row.expenseAppUserId, row.provider === "GOOGLE" ? "GOOGLE" : "EMAIL");
    }

    for (const row of rangeTxDailyRows) {
      dailyTxMap.set(row._id, row.txCount || 0);
      if (!dailyUsersMap.has(row._id)) dailyUsersMap.set(row._id, new Set());
      const daySet = dailyUsersMap.get(row._id);
      for (const uid of row.users || []) {
        if (!uid) continue;
        daySet.add(uid);
        activeInRangeSet.add(uid);
      }
    }

    const stdSignupMap = new Map(stdSignupDailyRows.map((r) => [r._id, r.count || 0]));
    const googleSignupMap = new Map(googleSignupDailyRows.map((r) => [r._id, r.count || 0]));

    let dailyActiveSum = 0;
    const trend = range.dayKeys.map((dayKey) => {
      const activeUsers = dailyUsersMap.get(dayKey)?.size || 0;
      const newSignups = (stdSignupMap.get(dayKey) || 0) + (googleSignupMap.get(dayKey) || 0);
      const transactions = dailyTxMap.get(dayKey) || 0;
      dailyActiveSum += activeUsers;
      return {
        dayKey,
        label: dayKey.slice(5), // MM-DD
        activeUsers,
        newSignups,
        transactions,
      };
    });

    // Resolve Email vs Google breakdown for active users in range
    const activeIds = Array.from(activeInRangeSet);
    const unresolvedIds = activeIds.filter((id) => !activeProviderMap.has(id));
    if (unresolvedIds.length > 0) {
      const [gMatched] = await Promise.all([
        GoogleAuthUserModel.distinct("expenseAppUserId", {
          expenseAppUserId: { $in: unresolvedIds },
        }),
      ]);
      const gSet = new Set(gMatched);
      for (const id of unresolvedIds) {
        activeProviderMap.set(id, gSet.has(id) ? "GOOGLE" : "EMAIL");
      }
    }

    let emailActiveInRange = 0;
    let googleActiveInRange = 0;
    let newActiveInRange = 0;
    for (const uid of activeIds) {
      if (activeProviderMap.get(uid) === "GOOGLE") googleActiveInRange += 1;
      else emailActiveInRange += 1;
      if (newInRangeSet.has(uid)) newActiveInRange += 1;
    }
    const returningInRange = Math.max(0, activeIds.length - newActiveInRange);

    // Activation Rate: % of new signups inside the range who created at least 1 transaction in range
    const txRangeUserSet = new Set((txRangeUsers || []).filter(Boolean));
    let activatedNewUsers = 0;
    for (const uid of newInRangeSet) {
      if (txRangeUserSet.has(uid)) activatedNewUsers += 1;
    }

    const totalUsers = stdTotal + googleTotal;
    const emailVerifiedUsers = stdVerifiedEmail + googleTotal;
    const phoneVerifiedUsers = stdVerifiedPhone + googleVerifiedPhone;
    const pct = (n, denom = totalUsers) =>
      denom > 0 ? Number(((n / denom) * 100).toFixed(1)) : 0;

    const dauToday = dauTodaySet.size;
    const wau7d = wauSet.size;
    const mau30d = mauSet.size;

    const payload = {
      generatedAt: now.toISOString(),
      range: {
        from: range.from,
        to: range.to,
        days: range.days,
      },
      engagement: {
        dauToday,
        wau7d,
        mau30d,
        stickinessPct: mau30d > 0 ? Number(((dauToday / mau30d) * 100).toFixed(1)) : 0,
        activeInRange: activeIds.length,
        avgDauInRange: range.days > 0 ? Number((dailyActiveSum / range.days).toFixed(1)) : 0,
        returningInRange,
        newActiveInRange,
        emailActiveInRange,
        googleActiveInRange,
        activationRatePct: pct(activatedNewUsers, newInRangeSet.size),
        activatedNewUsers,
        activityTelemetryStartedAt: earliestActivityDoc?.dayKey || null,
      },
      trend,
      users: {
        total: totalUsers,
        emailPassword: stdTotal,
        googleOAuth: googleTotal,
        emailVerified: emailVerifiedUsers,
        emailVerifiedPct: pct(emailVerifiedUsers),
        phoneVerified: phoneVerifiedUsers,
        phoneVerifiedPct: pct(phoneVerifiedUsers),
        newInRange: stdNewInRange + googleNewInRange,
        newEmailInRange: stdNewSet.size,
        newGoogleInRange: googleNewSet.size,
        new7d: stdNew7d + googleNew7d,
        new30d: stdNew30d + googleNew30d,
        suspended: stdSuspended + googleSuspended,
        pendingDeletions,
        unsubscribed: stdUnsub + googleUnsub,
      },
      support: {
        openMessages,
        announcementsSentInRange: sentAnnInRange,
      },
      adoption: [
        {
          module: "Transactions",
          records: txTotal,
          users: txUsersAll,
          inRangeRecords: txRangeCount,
          inRangeUsers: txRangeUserSet.size,
          adoptionPct: pct(txUsersAll),
          rangeAdoptionPct: pct(txRangeUserSet.size, Math.max(activeIds.length, 1)),
        },
        {
          module: "Accounts / Wallets",
          records: accTotal,
          users: accUsersAll,
          inRangeRecords: accRangeCount,
          inRangeUsers: accRangeUsers,
          adoptionPct: pct(accUsersAll),
          rangeAdoptionPct: pct(accRangeUsers, Math.max(activeIds.length, 1)),
        },
        {
          module: "Budgets",
          records: budgetTotal,
          users: budgetUsersAll,
          inRangeRecords: budgetRangeCount,
          inRangeUsers: budgetRangeUsers,
          adoptionPct: pct(budgetUsersAll),
          rangeAdoptionPct: pct(budgetRangeUsers, Math.max(activeIds.length, 1)),
        },
        {
          module: "Bill Reminders",
          records: billTotal,
          users: billUsersAll,
          inRangeRecords: billRangeCount,
          inRangeUsers: billRangeUsers,
          adoptionPct: pct(billUsersAll),
          rangeAdoptionPct: pct(billRangeUsers, Math.max(activeIds.length, 1)),
        },
        {
          module: "Savings Goals",
          records: goalTotal,
          users: goalUsersAll,
          inRangeRecords: goalRangeCount,
          inRangeUsers: goalRangeUsers,
          adoptionPct: pct(goalUsersAll),
          rangeAdoptionPct: pct(goalRangeUsers, Math.max(activeIds.length, 1)),
        },
        {
          module: "Recurring Rules",
          records: recTotal,
          users: recUsersAll,
          inRangeRecords: recRangeCount,
          inRangeUsers: recRangeUsers,
          adoptionPct: pct(recUsersAll),
          rangeAdoptionPct: pct(recRangeUsers, Math.max(activeIds.length, 1)),
        },
        {
          module: "Group Expenses",
          records: grpTotal,
          users: grpTotal,
          inRangeRecords: grpRangeCount,
          inRangeUsers: grpRangeCount,
          adoptionPct: null,
          rangeAdoptionPct: null,
        },
        {
          module: "Debt Planner",
          records: debtTotal,
          users: debtUsersAll,
          inRangeRecords: debtRangeCount,
          inRangeUsers: debtRangeUsers,
          adoptionPct: pct(debtUsersAll),
          rangeAdoptionPct: pct(debtRangeUsers, Math.max(activeIds.length, 1)),
        },
        {
          module: "MF & SIP Tracker",
          records: mfTotal,
          users: mfUsersAll,
          inRangeRecords: mfRangeCount,
          inRangeUsers: mfRangeUsers,
          adoptionPct: pct(mfUsersAll),
          rangeAdoptionPct: pct(mfRangeUsers, Math.max(activeIds.length, 1)),
        },
        {
          module: "Web Push Alerts",
          records: pushTotal,
          users: pushUsersAll,
          inRangeRecords: pushRangeCount,
          inRangeUsers: pushRangeUsers,
          adoptionPct: pct(pushUsersAll),
          rangeAdoptionPct: pct(pushRangeUsers, Math.max(activeIds.length, 1)),
        },
      ],
    };

    if (platformMetricsCacheMap.size >= MAX_METRICS_CACHE_KEYS) {
      const oldestKey = platformMetricsCacheMap.keys().next().value;
      platformMetricsCacheMap.delete(oldestKey);
    }
    platformMetricsCacheMap.set(cacheKey, {
      data: payload,
      expiresAt: Date.now() + PLATFORM_METRICS_TTL_MS,
    });

    return res.status(200).json({
      status: "success",
      cached: false,
      ...payload,
    });
  } catch (error) {
    console.error("[getPlatformMetrics] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load platform analytics.",
    });
  }
};

// ============================================================
// B1 — ACTIVE ADMIN SESSIONS & SECURITY CENTER
// ============================================================
const getSecuritySummary = async (req, res) => {
  try {
    const isSuper = req.admin.role === "SUPER_ADMIN";
    const now = new Date();
    const d24 = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const sessionQuery = {
      isRevoked: false,
      expiresAt: { $gt: now },
      ...(isSuper ? {} : { adminId: req.admin.adminId }),
    };

    const [
      sessions,
      admins,
      failedLogins24h,
      auditEvents24h,
    ] = await Promise.all([
      AdminRefreshTokenModel.find(sessionQuery)
        .select("_id adminId userAgent ip createdAt expiresAt")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      adminModel
        .find({})
        .select("adminId name email role isActive isRequestApproved totpEnabled")
        .lean(),
      AdminAuditLogModel.countDocuments({
        action: { $in: ["ADMIN_LOGIN_FAILED", "ADMIN_2FA_FAILED"] },
        createdAt: { $gte: d24 },
        ...(isSuper ? {} : { actorId: req.admin.adminId }),
      }),
      AdminAuditLogModel.countDocuments({
        createdAt: { $gte: d24 },
        ...(isSuper ? {} : { actorId: req.admin.adminId }),
      }),
    ]);

    const adminMap = new Map(admins.map((a) => [a.adminId, a]));
    const activeApprovedAdmins = admins.filter((a) => a.isActive && a.isRequestApproved);
    const twoFactorCount = activeApprovedAdmins.filter((a) => a.totpEnabled).length;
    const pendingRequests = admins.filter((a) => !a.isRequestApproved).length;
    const inactiveAdmins = admins.filter((a) => a.isRequestApproved && !a.isActive).length;

    const sanitizedSessions = sessions.map((s) => {
      const owner = adminMap.get(s.adminId);
      return {
        sessionId: String(s._id),
        adminId: s.adminId,
        adminName: owner?.name || "Admin",
        adminEmail: owner?.email || s.adminId,
        adminRole: owner?.role || "ADMIN",
        isOwnSession: s.adminId === req.admin.adminId,
        device: summarizeUserAgent(s.userAgent),
        ip: isSuper ? s.ip || "—" : maskIp(s.ip),
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      };
    });

    return res.status(200).json({
      status: "success",
      scope: isSuper ? "ALL" : "OWN",
      summary: {
        activeSessions: sanitizedSessions.length,
        activeAdmins: activeApprovedAdmins.length,
        twoFactorEnabledAdmins: twoFactorCount,
        twoFactorAdoptionPct:
          activeApprovedAdmins.length > 0
            ? Number(((twoFactorCount / activeApprovedAdmins.length) * 100).toFixed(0))
            : 0,
        pendingRequests,
        inactiveAdmins,
        failedLogins24h,
        auditEvents24h,
      },
      sessions: sanitizedSessions,
    });
  } catch (error) {
    console.error("[getSecuritySummary] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load security center data.",
    });
  }
};

const revokeAdminSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sessionId)) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid session identifier.",
      });
    }

    const session = await AdminRefreshTokenModel.findById(sessionId);
    if (!session || session.isRevoked) {
      return res.status(404).json({
        status: "failed",
        message: "Active session not found or already revoked.",
      });
    }

    const isSuper = req.admin.role === "SUPER_ADMIN";
    if (!isSuper && session.adminId !== req.admin.adminId) {
      return res.status(403).json({
        status: "failed",
        message: "Forbidden: You can only revoke your own sessions.",
      });
    }

    session.isRevoked = true;
    session.revokedAt = new Date();
    await session.save();

    await logAdminAction({
      req,
      action: "SESSION_REVOKED",
      targetType: "session",
      targetId: String(session._id),
      targetLabel: `Admin ${session.adminId} (${summarizeUserAgent(session.userAgent)})`,
      metadata: { targetAdminId: session.adminId },
    });

    return res.status(200).json({
      status: "success",
      message: "Session revoked successfully.",
    });
  } catch (error) {
    console.error("[revokeAdminSession] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to revoke session.",
    });
  }
};

const revokeAllSessionsForAdmin = async (req, res) => {
  try {
    const targetAdminId = req.body?.adminId
      ? String(req.body.adminId)
      : req.admin.adminId;
    const isSuper = req.admin.role === "SUPER_ADMIN";

    if (!isSuper && targetAdminId !== req.admin.adminId) {
      return res.status(403).json({
        status: "failed",
        message: "Forbidden: Only Super Admin can revoke other admins' sessions.",
      });
    }

    const result = await AdminRefreshTokenModel.updateMany(
      { adminId: targetAdminId, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date() } }
    );

    await logAdminAction({
      req,
      action: "SESSIONS_REVOKED_ALL",
      targetType: "session",
      targetId: targetAdminId,
      targetLabel: `Revoked ${result.modifiedCount || 0} active session(s)`,
      metadata: { targetAdminId, revokedCount: result.modifiedCount || 0 },
    });

    return res.status(200).json({
      status: "success",
      message: `Revoked ${result.modifiedCount || 0} active session(s).`,
      revokedCount: result.modifiedCount || 0,
    });
  } catch (error) {
    console.error("[revokeAllSessionsForAdmin] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to revoke sessions.",
    });
  }
};

// ============================================================
// B2 — DYNAMIC FEATURE FLAGS & MAINTENANCE CONTROLS
// ============================================================
const getAdminFeatureFlags = async (req, res) => {
  try {
    const flags = await getFeatureFlags(false);
    return res.status(200).json({
      status: "success",
      flags,
      definitions: FLAG_DEFINITIONS,
    });
  } catch (error) {
    console.error("[getAdminFeatureFlags] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load feature flags.",
    });
  }
};

const updateAdminFeatureFlags = async (req, res) => {
  try {
    const patch = req.body?.flags || req.body || {};
    const { flags, changed } = await updateFeatureFlags(patch, req.admin.email);

    if (Object.keys(changed).length > 0) {
      await logAdminAction({
        req,
        action: "FEATURE_FLAG_UPDATED",
        targetType: "feature_flag",
        targetId: Object.keys(changed).join(","),
        targetLabel: `Updated ${Object.keys(changed).length} feature flag(s)`,
        metadata: { changed },
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Feature flags updated successfully.",
      flags,
      changed,
    });
  } catch (error) {
    console.error("[updateAdminFeatureFlags] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update feature flags.",
    });
  }
};

const getPublicFeatureFlags = async (req, res) => {
  try {
    const flags = await getFeatureFlags(false);
    return res.status(200).json({
      status: "success",
      flags: {
        allowNewRegistrations: flags.allowNewRegistrations,
        maintenanceMode: flags.maintenanceMode,
        maintenanceBannerText: flags.maintenanceBannerText,
        enableGroupExpenses: flags.enableGroupExpenses,
        enableMfTracker: flags.enableMfTracker,
        enableWebPush: flags.enableWebPush,
        enableAiSmartEntry: flags.enableAiSmartEntry,
        enableAiReceiptOcr: flags.enableAiReceiptOcr,
        enableWhatsAppBot: flags.enableWhatsAppBot,
      },
    });
  } catch (error) {
    console.error("[getPublicFeatureFlags] Error:", error);
    return res.status(200).json({
      status: "success",
      flags: {
        allowNewRegistrations: true,
        maintenanceMode: false,
        maintenanceBannerText: "",
      },
    });
  }
};

// ============================================================
// C1 — PRIVACY-SAFE USER 360° SUMMARY & ACCOUNT SUSPENSION
// ============================================================
const findUserAcrossCollections = async (expenseAppUserId) => {
  const std = await userModel
    .findOne({ expenseAppUserId })
    .select("-password")
    .lean();
  if (std) return { user: std, provider: "EMAIL", Model: userModel };

  const gUser = await GoogleAuthUserModel.findOne({ expenseAppUserId })
    .select("-googleId")
    .lean();
  if (gUser) return { user: gUser, provider: "GOOGLE", Model: GoogleAuthUserModel };

  return null;
};

const getUser360Summary = async (req, res) => {
  try {
    const { userId } = req.params;
    const found = await findUserAcrossCollections(userId);
    if (!found) {
      return res.status(404).json({
        status: "failed",
        message: "User not found.",
      });
    }

    const { user, provider } = found;
    const isSuper = req.admin.role === "SUPER_ADMIN";

    // Strictly COUNTS ONLY — NEVER expose transaction notes, amounts, UPI IDs, or receipts!
    const [
      txCount,
      accountsCount,
      budgetsCount,
      billsCount,
      goalsCount,
      recurringCount,
      debtsCount,
      mfCount,
      pushDevices,
      deletionReq,
      activeRefreshSessions,
    ] = await Promise.all([
      transectionModel.countDocuments({ expenseAppUserId: userId }),
      accountModel.countDocuments({ expenseAppUserId: userId }),
      budgetModel.countDocuments({ expenseAppUserId: userId }),
      billReminderModel.countDocuments({ expenseAppUserId: userId }),
      financialGoalModel.countDocuments({ expenseAppUserId: userId }),
      RecurringRuleModel.countDocuments({ expenseAppUserId: userId }),
      DebtModel.countDocuments({ expenseAppUserId: userId }),
      InvestmentHoldingModel.countDocuments({ expenseAppUserId: userId }),
      PushSubscriptionModel.countDocuments({ expenseAppUserId: userId }),
      AccountDeletionRequestModel.findOne({ expenseAppUserId: userId, status: "PENDING" })
        .select("status requestedAt scheduledDeletionAt")
        .lean(),
      refreshTokenModel.countDocuments({
        expenseAppUserId: userId,
        isActive: true,
        expiresAt: { $gt: new Date() },
      }),
    ]);

    return res.status(200).json({
      status: "success",
      profile: {
        expenseAppUserId: user.expenseAppUserId,
        name: user.name || "—",
        email: user.email,
        phone: isSuper
          ? user.phoneNumber !== "Not Provided"
            ? `${user.phoneCountryCode || "+91"} ${user.phoneNumber}`
            : "Not Provided"
          : maskPhone(user.phoneNumber),
        registeredWith: provider,
        isEmailVerified: provider === "GOOGLE" ? true : Boolean(user.isVerified),
        isPhoneVerified: Boolean(user.isPhoneVerified),
        preferredCurrency: user.preferredCurrency || "INR",
        numberFormat: user.numberFormat || "indian",
        productUpdatesEnabled: !user.productUpdatesUnsubscribed,
        isSuspended: Boolean(user.isSuspended),
        suspendedReason: user.suspendedReason || "",
        suspendedAt: user.suspendedAt || null,
        suspendedBy: user.suspendedBy || null,
        createdAt: user.createdAt,
        activeSessions: activeRefreshSessions,
        deletionRequest: deletionReq || null,
      },
      featureUsage: {
        transactions: txCount,
        accounts: accountsCount,
        budgets: budgetsCount,
        bills: billsCount,
        goals: goalsCount,
        recurring: recurringCount,
        debts: debtsCount,
        mutualFunds: mfCount,
        pushDevices,
      },
      privacyNotice:
        "Privacy-safe summary only. Private ledger amounts, descriptions, receipts, and UPI IDs are hidden from Admins under DPDP Act 2023.",
    });
  } catch (error) {
    console.error("[getUser360Summary] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load user summary.",
    });
  }
};

const suspendUserAccount = async (req, res) => {
  try {
    const { userId } = req.params;
    const reason = String(req.body?.reason || "").trim().slice(0, 300);
    if (reason.length < 5) {
      return res.status(400).json({
        status: "failed",
        message: "Please provide a clear suspension reason (at least 5 characters).",
      });
    }

    const found = await findUserAcrossCollections(userId);
    if (!found) {
      return res.status(404).json({
        status: "failed",
        message: "User not found.",
      });
    }

    await found.Model.updateOne(
      { expenseAppUserId: userId },
      {
        $set: {
          isSuspended: true,
          suspendedReason: reason,
          suspendedAt: new Date(),
          suspendedBy: req.admin.email,
        },
      }
    );

    // Immediately invalidate all user refresh tokens so the user is locked out on next refresh/request
    const revoked = await refreshTokenModel.updateMany(
      { expenseAppUserId: userId, isActive: true },
      { $set: { isActive: false } }
    );

    clearPlatformMetricsCache();

    await logAdminAction({
      req,
      action: "USER_SUSPENDED",
      targetType: "user",
      targetId: userId,
      targetLabel: found.user.email,
      metadata: {
        provider: found.provider,
        reason,
        revokedRefreshTokens: revoked.modifiedCount || 0,
      },
    });

    return res.status(200).json({
      status: "success",
      message: `Account suspended and ${revoked.modifiedCount || 0} active session(s) revoked.`,
    });
  } catch (error) {
    console.error("[suspendUserAccount] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to suspend user account.",
    });
  }
};

const unsuspendUserAccount = async (req, res) => {
  try {
    const { userId } = req.params;
    const found = await findUserAcrossCollections(userId);
    if (!found) {
      return res.status(404).json({
        status: "failed",
        message: "User not found.",
      });
    }

    await found.Model.updateOne(
      { expenseAppUserId: userId },
      {
        $set: {
          isSuspended: false,
          suspendedReason: "",
          suspendedAt: null,
          suspendedBy: null,
        },
      }
    );

    clearPlatformMetricsCache();

    await logAdminAction({
      req,
      action: "USER_UNSUSPENDED",
      targetType: "user",
      targetId: userId,
      targetLabel: found.user.email,
      metadata: { provider: found.provider },
    });

    return res.status(200).json({
      status: "success",
      message: "Account reactivated successfully.",
    });
  } catch (error) {
    console.error("[unsuspendUserAccount] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to reactivate user account.",
    });
  }
};

// ============================================================
// C2 — CONTACT INBOX TICKET STATUS & INTERNAL NOTES
// ============================================================
const ALLOWED_CONTACT_STATUSES = ["OPEN", "IN_PROGRESS", "REPLIED", "RESOLVED"];

const updateContactMessageMeta = async (req, res) => {
  try {
    const { messageId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid message ID.",
      });
    }

    const msg = await ContactUsMessageModel.findById(messageId);
    if (!msg) {
      return res.status(404).json({
        status: "failed",
        message: "Contact message not found.",
      });
    }

    const updates = {};
    const changed = {};

    if (req.body.status !== undefined) {
      const nextStatus = String(req.body.status).toUpperCase().trim();
      if (!ALLOWED_CONTACT_STATUSES.includes(nextStatus)) {
        return res.status(400).json({
          status: "failed",
          message: `Invalid status. Allowed: ${ALLOWED_CONTACT_STATUSES.join(", ")}`,
        });
      }
      if (nextStatus !== msg.status) {
        changed.status = { before: msg.status, after: nextStatus };
        updates.status = nextStatus;
      }
    }

    if (req.body.internalNotes !== undefined) {
      const nextNotes = String(req.body.internalNotes || "").trim().slice(0, 1000);
      if (nextNotes !== (msg.internalNotes || "")) {
        changed.internalNotesUpdated = true;
        updates.internalNotes = nextNotes;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(200).json({
        status: "success",
        message: "No changes to save.",
        data: msg,
      });
    }

    updates.updatedBy = {
      adminId: req.admin.adminId,
      name: req.admin.name,
      email: req.admin.email,
      at: new Date(),
    };

    const updated = await ContactUsMessageModel.findByIdAndUpdate(
      messageId,
      { $set: updates },
      { new: true }
    ).lean();

    await logAdminAction({
      req,
      action: "CONTACT_STATUS_UPDATED",
      targetType: "contact_message",
      targetId: messageId,
      targetLabel: msg.email,
      metadata: changed,
    });

    return res.status(200).json({
      status: "success",
      message: "Ticket updated successfully.",
      data: updated,
    });
  } catch (error) {
    console.error("[updateContactMessageMeta] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update ticket status.",
    });
  }
};

module.exports = {
  getAuditLogs,
  exportAuditLogsCsv,
  getSystemHealth,
  refreshFxCacheNow,
  getPlatformMetrics,
  getSecuritySummary,
  revokeAdminSession,
  revokeAllSessionsForAdmin,
  getAdminFeatureFlags,
  updateAdminFeatureFlags,
  getPublicFeatureFlags,
  getUser360Summary,
  suspendUserAccount,
  unsuspendUserAccount,
  updateContactMessageMeta,
};
