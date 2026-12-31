const express = require("express");
const checkUserAuth = require("../middleware/userAuth");
const requireFeatureFlag = require("../middleware/requireFeatureFlag");
const { getAiStatus, parseSmartEntry, scanReceipt } = require("../controllers/aiController");

const router = express.Router();

// All AI endpoints require valid authenticated user JWT
router.use(checkUserAuth);

router.get("/status", getAiStatus);

// Smart Entry strictly honors Super Admin's enableAiSmartEntry runtime kill-switch
router.post(
  "/smart-entry",
  requireFeatureFlag(
    "enableAiSmartEntry",
    "AI Smart Entry is currently unavailable. Please enter details manually or contact ExpensePro support to request access."
  ),
  parseSmartEntry
);

// Receipt & Invoice OCR strictly scoped to 6mb JSON body cap + enableAiReceiptOcr kill-switch
router.post(
  "/receipt-scan",
  express.json({ limit: "6mb" }),
  requireFeatureFlag(
    "enableAiReceiptOcr",
    "AI Receipt Scanner is currently unavailable. Please enter details manually or contact ExpensePro support to request access."
  ),
  scanReceipt
);

module.exports = router;
