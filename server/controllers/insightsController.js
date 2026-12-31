const transectionModel = require("../models/transectionModel");
const RecurringRuleModel = require("../models/recurringRuleModel");
const budgetModel = require("../models/budgetModel");
const billReminderModel = require("../models/billReminderModel");
const financialGoalModel = require("../models/financialGoalModel");
const AccountModel = require("../models/accountModel");
const { runSmartAudit } = require("../utils/transactionInsightsEngine");
const { runForecastAndAnomalyScan } = require("../utils/forecastingEngine");
const { computeFinancialHealthScore } = require("../utils/financialHealthEngine");
const { sendPushToUser } = require("../services/webPushService");

const formatInrShort = (val) => `₹${Math.round(Number(val) || 0).toLocaleString("en-IN")}`;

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
        .find({ expenseAppUserId, type: { $in: ["Income", "Expense"] } })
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

const loadForecastData = async (expenseAppUserId) => {
  const [transactions, budgets, recurringRules, bills] = await Promise.all([
    transectionModel
      .find({ expenseAppUserId, type: { $in: ["Income", "Expense"] } })
      .select("transactionId amount type category refrence date")
      .sort({ date: -1 })
      .limit(3000)
      .lean(),
    budgetModel
      .find({ expenseAppUserId, isActive: true })
      .select("budgetId category amount period startDate endDate alertThreshold isActive")
      .lean(),
    RecurringRuleModel.find({ expenseAppUserId })
      .select("recurringId title amount type frequency isPaused completed")
      .lean(),
    billReminderModel
      .find({ expenseAppUserId, isPaid: false, isActive: true })
      .select("reminderId billName amount dueDate isPaid isActive")
      .lean(),
  ]);

  return runForecastAndAnomalyScan({ transactions, budgets, recurringRules, bills });
};

// GET /api/v1/insights/forecast
// Pure math: Budget Burn-Rate, 30/90-day Cashflow Projection, and Z-Score Spending Spikes
const getForecastInsights = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    if (!expenseAppUserId) {
      return res.status(401).json({ status: "failed", message: "Unauthorized user." });
    }

    const result = await loadForecastData(expenseAppUserId);
    return res.status(200).json({
      status: "success",
      ...result,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("getForecastInsights error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to compute cashflow forecast & anomaly insights.",
    });
  }
};

// POST /api/v1/insights/notify-forecast
// Sends a concise Web Push summary of the top urgent burn-rate risk or spending spike
const notifyForecastAlerts = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    if (!expenseAppUserId) {
      return res.status(401).json({ status: "failed", message: "Unauthorized user." });
    }

    const result = await loadForecastData(expenseAppUserId);
    const urgentBudget = result.budgetForecasts.find(
      (b) => b.status === "exceeded" || b.status === "at_risk"
    );
    const topAnomaly = result.anomalies[0];

    if (!urgentBudget && !topAnomaly) {
      return res.status(200).json({
        status: "success",
        sent: 0,
        message: "Everything looks on track — no urgent budget risks or spending spikes right now!",
      });
    }

    const title = urgentBudget
      ? urgentBudget.status === "exceeded"
        ? `Budget Exceeded: ${urgentBudget.category}`
        : `Burn-Rate Warning: ${urgentBudget.category}`
      : `Spending Spike: ${topAnomaly.category}`;

    const body = urgentBudget
      ? urgentBudget.status === "exceeded"
        ? `Spent ${formatInrShort(urgentBudget.spent)} of ${formatInrShort(urgentBudget.budgetAmount)}. Pause spending here to stay on plan.`
        : `At ${formatInrShort(urgentBudget.dailyBurnRate)}/day, you'll exceed your ${urgentBudget.category} budget in ${urgentBudget.daysUntilExceeded} day${urgentBudget.daysUntilExceeded === 1 ? "" : "s"}.`
      : `Your ${topAnomaly.category} spend is ${topAnomaly.multiplier}× higher than your baseline average (${formatInrShort(topAnomaly.currentAmount)} vs ${formatInrShort(topAnomaly.baselineAverage)}).`;

    const pushRes = await sendPushToUser(
      expenseAppUserId,
      {
        title,
        body,
        url: "/user/insights",
        tag: "expensepro-forecast-alert",
        requireInteraction: true,
      },
      { category: "budgetAlerts" }
    );

    if (pushRes.sent === 0) {
      return res.status(400).json({
        status: "failed",
        message: "No active push devices found. Enable Push Alerts in My Profile first.",
      });
    }

    return res.status(200).json({
      status: "success",
      sent: pushRes.sent,
      message: `Forecast alert sent to ${pushRes.sent} device${pushRes.sent > 1 ? "s" : ""}!`,
    });
  } catch (error) {
    console.error("notifyForecastAlerts error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to send forecast push alert.",
    });
  }
};

// GET /api/v1/insights/health-score
// Pure deterministic Financial Health Score (0-100) across 5 pillars
const getHealthScoreInsights = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    if (!expenseAppUserId) {
      return res.status(401).json({ status: "failed", message: "Unauthorized user." });
    }

    const [transactions, budgets, bills, goals, accounts] = await Promise.all([
      transectionModel
        .find({ expenseAppUserId })
        .select("transactionId amount type category date accountId toAccountId isTransfer")
        .sort({ date: -1 })
        .limit(3000)
        .lean(),
      budgetModel
        .find({ expenseAppUserId, isActive: true })
        .select("budgetId category amount startDate endDate alertThreshold isActive")
        .lean(),
      billReminderModel
        .find({ expenseAppUserId, isActive: true })
        .select("reminderId dueDate isPaid isActive")
        .lean(),
      financialGoalModel
        .find({ expenseAppUserId })
        .select("goalId targetAmount currentAmount")
        .lean(),
      AccountModel.find({ expenseAppUserId, isArchived: false }).lean(),
    ]);

    const result = computeFinancialHealthScore({
      transactions,
      budgets,
      bills,
      goals,
      accounts,
    });

    return res.status(200).json({
      status: "success",
      ...result,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("getHealthScoreInsights error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to calculate Financial Health Score.",
    });
  }
};

module.exports = {
  getSmartScanInsights,
  getForecastInsights,
  notifyForecastAlerts,
  getHealthScoreInsights,
};
