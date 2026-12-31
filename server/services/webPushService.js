const crypto = require("crypto");
const webpush = require("web-push");
const PushSubscriptionModel = require("../models/pushSubscriptionModel");
const AppConfigModel = require("../models/appConfigModel");

const VAPID_CONFIG_KEY = "web_push_vapid_keys";
const DEFAULT_SUBJECT = "mailto:admin@expensepro.app";

let cachedKeys = null;
let configured = false;
let initPromise = null;

/**
 * SHA-256 hash of subscription endpoint for safe unique indexing & account-switch reassignment.
 */
const hashEndpoint = (endpoint) =>
  crypto.createHash("sha256").update(String(endpoint || "")).digest("hex");

/**
 * Strict endpoint validation (HTTPS only, reject non-standard schemes & malformed URLs).
 */
const isValidPushEndpoint = (endpoint) => {
  if (typeof endpoint !== "string" || endpoint.length < 16 || endpoint.length > 2048) {
    return false;
  }
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    // Block localhost / private IP ranges to prevent SSRF abuse
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Validate base64url key strings required by Web Push encryption.
 */
const isValidSubscriptionKeys = (keys) => {
  if (!keys || typeof keys !== "object") return false;
  const p256dh = String(keys.p256dh || "");
  const auth = String(keys.auth || "");
  const base64UrlRe = /^[A-Za-z0-9_-]{16,256}={0,2}$/;
  return base64UrlRe.test(p256dh) && base64UrlRe.test(auth);
};

/**
 * Validate relative in-app URLs so notification clicks can never open external/javascript URLs.
 */
const sanitizeNotificationUrl = (rawUrl) => {
  if (typeof rawUrl !== "string") return "/user";
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/user";
  return trimmed.slice(0, 240);
};

/**
 * Lazily resolves VAPID keys:
 * 1) Prefers `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` from environment variables (recommended for prod).
 * 2) Otherwise loads or generates a persistent keypair stored in MongoDB `app_configs`.
 */
const ensureVapidConfigured = async () => {
  if (configured && cachedKeys) return cachedKeys;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
    const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
    const subject = process.env.VAPID_SUBJECT?.trim() || DEFAULT_SUBJECT;

    let keys = null;
    let source = "env";

    if (envPublic && envPrivate) {
      keys = { publicKey: envPublic, privateKey: envPrivate, subject };
    } else {
      const existing = await AppConfigModel.findOne({ key: VAPID_CONFIG_KEY }).lean();
      if (existing?.value?.publicKey && existing?.value?.privateKey) {
        keys = {
          publicKey: existing.value.publicKey,
          privateKey: existing.value.privateKey,
          subject: existing.value.subject || subject,
        };
        source = "mongo_cache";
      } else {
        const generated = webpush.generateVAPIDKeys();
        keys = {
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
          subject,
        };
        await AppConfigModel.updateOne(
          { key: VAPID_CONFIG_KEY },
          { $setOnInsert: { key: VAPID_CONFIG_KEY, value: keys } },
          { upsert: true }
        );
        // Re-read in case two instances raced on startup
        const saved = await AppConfigModel.findOne({ key: VAPID_CONFIG_KEY }).lean();
        if (saved?.value?.publicKey && saved?.value?.privateKey) {
          keys = {
            publicKey: saved.value.publicKey,
            privateKey: saved.value.privateKey,
            subject: saved.value.subject || subject,
          };
        }
        source = "auto_generated";
      }
    }

    webpush.setVapidDetails(keys.subject || DEFAULT_SUBJECT, keys.publicKey, keys.privateKey);
    cachedKeys = { ...keys, source };
    configured = true;
    console.log(`[WebPush] VAPID configured (source: ${source})`);
    return cachedKeys;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
};

const getPublicVapidKey = async () => {
  const keys = await ensureVapidConfigured();
  return { publicKey: keys.publicKey, source: keys.source };
};

/**
 * Send a JSON push payload to a single user's active devices matching the given preference key.
 * Automatically prunes expired (404/410) subscriptions.
 */
const { getFeatureFlags } = require("./featureFlagService");

const sendPushToUser = async (
  expenseAppUserId,
  payload,
  { category = null } = {}
) => {
  if (!expenseAppUserId) return { sent: 0, failed: 0, pruned: 0 };

  try {
    const flags = await getFeatureFlags();
    if (flags.enableWebPush === false) {
      return { sent: 0, failed: 0, pruned: 0, skippedReason: "FEATURE_DISABLED" };
    }

    await ensureVapidConfigured();

    const query = { expenseAppUserId, isActive: true };
    if (category && ["budgetAlerts", "billReminders", "groupExpenses"].includes(category)) {
      query[`preferences.${category}`] = { $ne: false };
    }

    const subs = await PushSubscriptionModel.find(query).lean();
    if (!subs.length) return { sent: 0, failed: 0, pruned: 0 };

    const safePayload = JSON.stringify({
      title: String(payload.title || "ExpensePro").slice(0, 100),
      body: String(payload.body || "").slice(0, 260),
      url: sanitizeNotificationUrl(payload.url),
      tag: String(payload.tag || "expensepro-alert").slice(0, 80),
      icon: "/logo192.png",
      badge: "/favicon-32x32.png",
      timestamp: Date.now(),
      requireInteraction: Boolean(payload.requireInteraction),
    });

    let sent = 0;
    let failed = 0;
    let pruned = 0;

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            safePayload,
            { TTL: 60 * 60 * 12 } // 12-hour TTL for offline devices
          );
          sent += 1;
          await PushSubscriptionModel.updateOne(
            { _id: sub._id },
            { $set: { lastSuccessAt: new Date(), failureCount: 0 } }
          );
        } catch (err) {
          const status = err?.statusCode;
          if (status === 404 || status === 410) {
            await PushSubscriptionModel.deleteOne({ _id: sub._id });
            pruned += 1;
          } else {
            failed += 1;
            const nextFailCount = (sub.failureCount || 0) + 1;
            await PushSubscriptionModel.updateOne(
              { _id: sub._id },
              {
                $set: {
                  lastFailureAt: new Date(),
                  failureCount: nextFailCount,
                  // Auto-disable endpoints that persistently fail 8+ consecutive times
                  ...(nextFailCount >= 8 ? { isActive: false } : {}),
                },
              }
            );
          }
        }
      })
    );

    return { sent, failed, pruned };
  } catch (err) {
    console.error("[WebPush] sendPushToUser error:", err.message);
    return { sent: 0, failed: 0, pruned: 0 };
  }
};

/**
 * Send push notifications to multiple users concurrently (e.g. group expense members).
 */
const sendPushToUsers = async (userIds = [], payload, options = {}) => {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!uniqueIds.length) return { sent: 0, failed: 0, pruned: 0 };

  const results = await Promise.allSettled(
    uniqueIds.map((uid) => sendPushToUser(uid, payload, options))
  );

  return results.reduce(
    (acc, r) => {
      if (r.status === "fulfilled" && r.value) {
        acc.sent += r.value.sent;
        acc.failed += r.value.failed;
        acc.pruned += r.value.pruned;
      }
      return acc;
    },
    { sent: 0, failed: 0, pruned: 0 }
  );
};

module.exports = {
  hashEndpoint,
  isValidPushEndpoint,
  isValidSubscriptionKeys,
  sanitizeNotificationUrl,
  ensureVapidConfigured,
  getPublicVapidKey,
  sendPushToUser,
  sendPushToUsers,
};
