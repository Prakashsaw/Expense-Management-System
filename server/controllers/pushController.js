const PushSubscriptionModel = require("../models/pushSubscriptionModel");
const {
  hashEndpoint,
  isValidPushEndpoint,
  isValidSubscriptionKeys,
  getPublicVapidKey,
  sendPushToUser,
} = require("../services/webPushService");

const sanitizeDeviceLabel = (raw) =>
  String(raw || "Browser Device")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, 100) || "Browser Device";

/**
 * GET /api/v1/push/public-key
 * Returns ONLY the public VAPID key (safe for browser subscription).
 */
const getPublicKey = async (req, res) => {
  try {
    const { publicKey } = await getPublicVapidKey();
    return res.status(200).json({ status: "success", publicKey });
  } catch (err) {
    console.error("[PushController] getPublicKey error:", err.message);
    return res.status(500).json({
      status: "failed",
      message: "Push notification service is not ready yet.",
    });
  }
};

/**
 * GET /api/v1/push/status
 * Returns active device count and effective notification preferences for the logged-in user.
 */
const getPushStatus = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const subs = await PushSubscriptionModel.find({
      expenseAppUserId: userId,
      isActive: true,
    })
      .select("endpointHash deviceLabel preferences lastSuccessAt updatedAt")
      .lean();

    const defaultPrefs = {
      budgetAlerts: true,
      billReminders: true,
      groupExpenses: true,
    };

    const effectivePrefs = subs.length
      ? {
          budgetAlerts: subs[0].preferences?.budgetAlerts !== false,
          billReminders: subs[0].preferences?.billReminders !== false,
          groupExpenses: subs[0].preferences?.groupExpenses !== false,
        }
      : defaultPrefs;

    return res.status(200).json({
      status: "success",
      deviceCount: subs.length,
      preferences: effectivePrefs,
      devices: subs.map((s) => ({
        id: s.endpointHash.slice(0, 12),
        deviceLabel: s.deviceLabel,
        lastSuccessAt: s.lastSuccessAt,
      })),
    });
  } catch (err) {
    console.error("[PushController] getPushStatus error:", err.message);
    return res.status(500).json({ status: "failed", message: "Failed to fetch push status." });
  }
};

/**
 * POST /api/v1/push/subscribe
 * Validates and saves (or reassigns on account switch) a browser PushSubscription.
 */
const subscribeDevice = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { subscription, deviceLabel, preferences } = req.body || {};

    if (
      !subscription ||
      !isValidPushEndpoint(subscription.endpoint) ||
      !isValidSubscriptionKeys(subscription.keys)
    ) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid push subscription payload.",
      });
    }

    const endpointHash = hashEndpoint(subscription.endpoint);
    const nextPrefs = {
      budgetAlerts: preferences?.budgetAlerts !== false,
      billReminders: preferences?.billReminders !== false,
      groupExpenses: preferences?.groupExpenses !== false,
    };

    await PushSubscriptionModel.findOneAndUpdate(
      { endpointHash },
      {
        $set: {
          expenseAppUserId: userId,
          endpoint: subscription.endpoint.trim(),
          endpointHash,
          keys: {
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
          },
          deviceLabel: sanitizeDeviceLabel(deviceLabel),
          preferences: nextPrefs,
          isActive: true,
          failureCount: 0,
        },
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({
      status: "success",
      message: "Push notifications enabled on this device!",
      preferences: nextPrefs,
    });
  } catch (err) {
    console.error("[PushController] subscribeDevice error:", err.message);
    return res.status(500).json({
      status: "failed",
      message: "Could not save push subscription.",
    });
  }
};

/**
 * POST /api/v1/push/unsubscribe
 * Unsubscribes a single browser endpoint belonging to the logged-in user.
 */
const unsubscribeDevice = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { endpoint } = req.body || {};

    if (!endpoint || typeof endpoint !== "string") {
      return res.status(400).json({ status: "failed", message: "Endpoint is required." });
    }

    const endpointHash = hashEndpoint(endpoint);
    await PushSubscriptionModel.deleteOne({ endpointHash, expenseAppUserId: userId });

    return res.status(200).json({
      status: "success",
      message: "Push notifications disabled on this device.",
    });
  } catch (err) {
    console.error("[PushController] unsubscribeDevice error:", err.message);
    return res.status(500).json({
      status: "failed",
      message: "Failed to disable push notifications.",
    });
  }
};

/**
 * PUT /api/v1/push/preferences
 * Updates notification category preferences across all active devices for the user.
 */
const updatePreferences = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { budgetAlerts, billReminders, groupExpenses } = req.body || {};

    const nextPrefs = {
      budgetAlerts: budgetAlerts !== false,
      billReminders: billReminders !== false,
      groupExpenses: groupExpenses !== false,
    };

    await PushSubscriptionModel.updateMany(
      { expenseAppUserId: userId },
      { $set: { preferences: nextPrefs } }
    );

    return res.status(200).json({
      status: "success",
      message: "Push notification preferences updated!",
      preferences: nextPrefs,
    });
  } catch (err) {
    console.error("[PushController] updatePreferences error:", err.message);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update notification preferences.",
    });
  }
};

/**
 * POST /api/v1/push/test
 * Sends an immediate test push notification to all active devices of the logged-in user.
 */
const sendTestNotification = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const result = await sendPushToUser(userId, {
      title: "ExpensePro Alerts Active! 🔔",
      body: "You'll now get instant alerts for 80% budgets, upcoming bills, and group expenses.",
      url: "/user",
      tag: "expensepro-test-push",
    });

    if (result.sent === 0) {
      return res.status(400).json({
        status: "failed",
        message: "No active push devices found. Enable push notifications on this device first.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: `Test alert sent to ${result.sent} device${result.sent > 1 ? "s" : ""}!`,
      result,
    });
  } catch (err) {
    console.error("[PushController] sendTestNotification error:", err.message);
    return res.status(500).json({
      status: "failed",
      message: "Failed to send test notification.",
    });
  }
};

module.exports = {
  getPublicKey,
  getPushStatus,
  subscribeDevice,
  unsubscribeDevice,
  updatePreferences,
  sendTestNotification,
};
