const express = require("express");
const checkUserAuth = require("../middleware/userAuth");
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

router.get("/public-key", getPublicKey);
router.get("/status", getPushStatus);
router.post("/subscribe", subscribeDevice);
router.post("/unsubscribe", unsubscribeDevice);
router.put("/preferences", updatePreferences);
router.post("/test", sendTestNotification);

module.exports = router;
