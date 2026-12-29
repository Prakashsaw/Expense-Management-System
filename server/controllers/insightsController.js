const transectionModel = require("../models/transectionModel");
const RecurringRuleModel = require("../models/recurringRuleModel");
const { runSmartAudit } = require("../utils/transactionInsightsEngine");

// GET /api/v1/insights/smart-scan
// Pure rule-based Duplicate & Subscription scan strictly scoped to the authenticated user.
const getSmartScanInsights = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    if (!expenseAppUserId) {
      return res.status(401).json({ status: "failed", message: "Unauthorized user." });
    }

    const [transactions, recurringRules] = await Promise.all([
      transectionModel
        .find({ expenseAppUserId })
        .select("transactionId amount type category refrence description date")
        .sort({ date: -1 })
        .limit(2000)
        .lean(),
      RecurringRuleModel.find({ expenseAppUserId })
        .select("recurringId title amount category frequency completed isPaused")
        .lean(),
    ]);

    const result = runSmartAudit({ transactions, recurringRules });

    return res.status(200).json({
      status: "success",
      ...result,
      scannedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("getSmartScanInsights error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to run smart transaction audit.",
    });
  }
};

module.exports = {
  getSmartScanInsights,
};
