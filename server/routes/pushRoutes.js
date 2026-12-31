const express = require("express");
const checkUserAuth = require("../middleware/userAuth");
const requireFeatureFlag = require("../middleware/requireFeatureFlag");
const {
  getPublicKey,
  getPushStatus,
  subscribeDevice,
  unsubscribeDevice,
  updatePreferences,
  sendTestNotification,
} = require("../controllers/pushController");

const router = express.Router();

// All push routes require an authenticated user JWT
router.use(checkUserAuth);

const requirePushEnabled = requireFeatureFlag(
  "enableWebPush",
  "Web Push Notifications are temporarily paused by the administrator."
);

router.get("/public-key", getPublicKey);
router.get("/status", getPushStatus);
router.post("/subscribe", requirePushEnabled, subscribeDevice);
router.post("/unsubscribe", unsubscribeDevice);
router.put("/preferences", requirePushEnabled, updatePreferences);
router.post("/test", requirePushEnabled, sendTestNotification);

module.exports = router;
