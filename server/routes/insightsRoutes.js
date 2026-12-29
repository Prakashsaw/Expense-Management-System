const express = require("express");
const { getSmartScanInsights } = require("../controllers/insightsController");
const checkUserAuth = require("../middleware/userAuth");

const router = express.Router();

// Strictly authenticated user-only analytics routes
router.use(checkUserAuth);

router.get("/smart-scan", getSmartScanInsights);

module.exports = router;
