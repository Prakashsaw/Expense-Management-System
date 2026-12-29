const express = require("express");
const {
  createRecurringRule,
  getAllRecurringRules,
  updateRecurringRule,
  togglePauseRecurringRule,
  toggleSkipNextCycle,
  runRecurringRuleNow,
  deleteRecurringRule,
} = require("../controllers/recurringController");
const checkUserAuth = require("../middleware/userAuth");

const router = express.Router();

// All recurring routes strictly require authenticated user JWT
router.use(checkUserAuth);

router.post("/create", createRecurringRule);
router.get("/all", getAllRecurringRules);
router.put("/:recurringId", updateRecurringRule);
router.patch("/:recurringId/toggle-pause", togglePauseRecurringRule);
router.patch("/:recurringId/skip-next", toggleSkipNextCycle);
router.post("/:recurringId/run-now", runRecurringRuleNow);
router.delete("/:recurringId", deleteRecurringRule);

module.exports = router;
