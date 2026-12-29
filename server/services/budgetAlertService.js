const budgetModel = require("../models/budgetModel");
const transectionModel = require("../models/transectionModel");
const { sendPushToUser } = require("./webPushService");

const formatInrShort = (val) => {
  const n = Math.round(Number(val) || 0);
  return `₹${n.toLocaleString("en-IN")}`;
};

const toUtcStartOfDay = (d) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  dt.setUTCHours(0, 0, 0, 0);
  return dt;
};

const toUtcEndOfDay = (d) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  dt.setUTCHours(23, 59, 59, 999);
  return dt;
};

/**
 * Evaluates a single budget document's current spending and fires a deduped
 * Web Push notification if spending has crossed its alertThreshold (default 80%) or 100%.
 */
const evaluateSingleBudgetAlert = async (budget, { forceReset = false } = {}) => {
  if (!budget || !budget.isActive) return { triggered: false };

  const budgetAmount = Number(budget.amount) || 0;
  if (budgetAmount <= 0) return { triggered: false };

  const startBound = toUtcStartOfDay(budget.startDate) || new Date(budget.startDate);
  const endBound = toUtcEndOfDay(budget.endDate) || new Date(budget.endDate);

  const spendAgg = await transectionModel.aggregate([
    {
      $match: {
        expenseAppUserId: budget.expenseAppUserId,
        type: "Expense",
        category: budget.category,
        date: { $gte: startBound, $lte: endBound },
      },
    },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);

  const totalSpent = Number(spendAgg[0]?.total || 0);
  const pct = (totalSpent / budgetAmount) * 100;
  const threshold = Number(budget.alertThreshold ?? 80);

  const periodKey = `${new Date(budget.startDate).toISOString().slice(0, 10)}_${new Date(
    budget.endDate
  )
    .toISOString()
    .slice(0, 10)}`;

  // Reset alert state automatically if period changed or budget was explicitly updated
  const alreadyLevel =
    !forceReset && budget.lastAlertPeriodKey === periodKey
      ? budget.lastAlertLevel || "none"
      : "none";

  if (pct >= 100 && alreadyLevel !== "exceeded") {
    const pushRes = await sendPushToUser(
      budget.expenseAppUserId,
      {
        title: `Budget Exceeded: ${budget.category}`,
        body: `You've spent ${formatInrShort(totalSpent)} of ${formatInrShort(
          budgetAmount
        )} (${pct.toFixed(0)}%) for your ${budget.period.toLowerCase()} budget.`,
        url: "/user/budgets",
        tag: `budget-${budget.budgetId}-exceeded`,
        requireInteraction: true,
      },
      { category: "budgetAlerts" }
    );

    if (pushRes.sent > 0) {
      budget.lastAlertLevel = "exceeded";
      budget.lastAlertPeriodKey = periodKey;
      await budget.save();
    }
    console.log(
      `[BudgetAlertService] ${budget.category} (${pct.toFixed(1)}%) exceeded alert -> sent=${pushRes.sent}, failed=${pushRes.failed}`
    );
    return { triggered: true, level: "exceeded", pushRes };
  }

  if (pct >= threshold && pct < 100 && alreadyLevel === "none") {
    const pushRes = await sendPushToUser(
      budget.expenseAppUserId,
      {
        title: `${Math.round(pct)}% Budget Used: ${budget.category}`,
        body: `Spent ${formatInrShort(totalSpent)} of ${formatInrShort(
          budgetAmount
        )}. Only ${formatInrShort(Math.max(budgetAmount - totalSpent, 0))} left.`,
        url: "/user/budgets",
        tag: `budget-${budget.budgetId}-threshold`,
      },
      { category: "budgetAlerts" }
    );

    if (pushRes.sent > 0) {
      budget.lastAlertLevel = "threshold";
      budget.lastAlertPeriodKey = periodKey;
      await budget.save();
    }
    console.log(
      `[BudgetAlertService] ${budget.category} (${pct.toFixed(1)}%) threshold alert -> sent=${pushRes.sent}, failed=${pushRes.failed}`
    );
    return { triggered: true, level: "threshold", pushRes };
  }

  if (pct < threshold && budget.lastAlertLevel !== "none") {
    // Spending dropped below threshold — reset so future crossings notify cleanly
    budget.lastAlertLevel = "none";
    budget.lastAlertPeriodKey = periodKey;
    await budget.save();
  }

  return { triggered: false, pct };
};

/**
 * Checks whether an Expense transaction pushes any active overlapping budget
 * past its alert threshold (default 80%) or over 100%, and sends a deduped Web Push alert.
 * Never throws or blocks the caller's transaction save.
 */
const checkAndNotifyBudgetAlerts = async ({ expenseAppUserId, category, txDate }) => {
  try {
    const cleanCategory = String(category || "").trim();
    if (!expenseAppUserId || !cleanCategory) return;

    const dateObj = txDate ? new Date(txDate) : new Date();
    if (Number.isNaN(dateObj.getTime())) return;

    // Fetch all active budgets for this user & category, then compare with full UTC day bounds
    // so transactions saved at any time of day match cleanly.
    const candidateBudgets = await budgetModel.find({
      expenseAppUserId,
      category: cleanCategory,
      isActive: true,
    });

    if (!candidateBudgets.length) return;

    const txStart = toUtcStartOfDay(dateObj);
    const txEnd = toUtcEndOfDay(dateObj);

    const overlapping = candidateBudgets.filter((b) => {
      const bStart = toUtcStartOfDay(b.startDate);
      const bEnd = toUtcEndOfDay(b.endDate);
      if (!bStart || !bEnd || !txStart || !txEnd) return false;
      return txEnd >= bStart && txStart <= bEnd;
    });

    if (!overlapping.length) {
      console.log(
        `[BudgetAlertService] No overlapping budget for ${cleanCategory} on ${dateObj.toISOString().slice(0, 10)}`
      );
      return;
    }

    for (const budget of overlapping) {
      await evaluateSingleBudgetAlert(budget);
    }
  } catch (err) {
    console.error("[BudgetAlertService] Error:", err.message);
  }
};

/**
 * Checks a single budget immediately after creation or update.
 * Never throws or blocks the caller's response.
 */
const checkAndNotifyBudgetById = async (budgetId, expenseAppUserId, options = {}) => {
  try {
    if (!budgetId || !expenseAppUserId) return;
    const budget = await budgetModel.findOne({ budgetId, expenseAppUserId });
    if (!budget) return;
    await evaluateSingleBudgetAlert(budget, options);
  } catch (err) {
    console.error("[BudgetAlertService] checkAndNotifyBudgetById error:", err.message);
  }
};

module.exports = {
  evaluateSingleBudgetAlert,
  checkAndNotifyBudgetAlerts,
  checkAndNotifyBudgetById,
};
