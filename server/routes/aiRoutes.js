const express = require("express");
const checkUserAuth = require("../middleware/userAuth");
const requireFeatureFlag = require("../middleware/requireFeatureFlag");
const {
  getAiStatus,
  parseSmartEntry,
  scanReceipt,
  cleanMerchantsBatch,
  saveMerchantRule,
  listMerchantRules,
  deleteMerchantRule,
  askAssistant,
  listChatSessions,
  getChatSession,
  deleteChatSession,
  togglePinChatSession,
  parseBankStatementPdf,
} = require("../controllers/aiController");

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

// Feature 2.3 — UPI Merchant Cleaner & 3-Tier Auto-Categorizer
router.post(
  "/clean-merchants",
  requireFeatureFlag(
    "enableAiCategorizer",
    "AI Auto-Categorization is currently unavailable. Please categorize manually or contact ExpensePro support."
  ),
  cleanMerchantsBatch
);
router.get("/merchant-rules", listMerchantRules);
router.post("/merchant-rules", saveMerchantRule);
router.delete("/merchant-rules/:id", deleteMerchantRule);

// Feature 2.4 — Ask ExpensePro Read-Only Finance Assistant (+ Saved Conversation History)
router.post(
  "/ask",
  requireFeatureFlag(
    "enableAskExpensePro",
    "Ask ExpensePro is currently unavailable. Please check Analytics & Smart Audit or contact ExpensePro support."
  ),
  askAssistant
);
router.get("/chat-sessions", listChatSessions);
router.get("/chat-sessions/:sessionId", getChatSession);
router.patch("/chat-sessions/:sessionId/pin", togglePinChatSession);
router.delete("/chat-sessions/:sessionId", deleteChatSession);

// Feature 2.7 — Bank Statement PDF Auto-Parser (scoped 10mb body cap, strictly in-memory)
router.post(
  "/bank-statement-parse",
  express.json({ limit: "10mb" }),
  requireFeatureFlag(
    "enableBankPdfParser",
    "Bank Statement PDF Auto-Parser is currently unavailable. Please use CSV/Excel import or contact ExpensePro support."
  ),
  parseBankStatementPdf
);

module.exports = router;
