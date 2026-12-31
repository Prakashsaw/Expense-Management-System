const express = require("express");
const {
  getSmartScanInsights,
  getForecastInsights,
  notifyForecastAlerts,
  getHealthScoreInsights,
} = require("../controllers/insightsController");
const checkUserAuth = require("../middleware/userAuth");

const router = express.Router();

// Strictly authenticated user-only analytics routes
router.use(checkUserAuth);

router.get("/smart-scan", getSmartScanInsights);
router.get("/forecast", getForecastInsights);
router.get("/health-score", getHealthScoreInsights);
router.post("/notify-forecast", notifyForecastAlerts);

module.exports = router;
