const express = require("express");
const checkUserAuth = require("../middleware/userAuth");
const requireFeatureFlag = require("../middleware/requireFeatureFlag");
const {
  searchMutualFunds,
  getSchemeNavPreview,
  getPortfolio,
  createHolding,
  updateHolding,
  deleteHolding,
} = require("../controllers/investmentController");

const router = express.Router();

// All Mutual Fund / SIP tracker routes strictly require authenticated user JWT & active feature flag
router.use(checkUserAuth);
router.use(
  requireFeatureFlag(
    "enableMfTracker",
    "Mutual Funds & SIP Tracker is temporarily paused by the administrator."
  )
);

router.get("/search", searchMutualFunds);
router.get("/nav/:schemeCode", getSchemeNavPreview);
router.get("/portfolio", getPortfolio);
router.post("/create", createHolding);
router.put("/:holdingId", updateHolding);
router.delete("/:holdingId", deleteHolding);

module.exports = router;
