const moment = require("moment");
const { customAlphabet } = require("nanoid");
const RecurringRuleModel = require("../models/recurringRuleModel");
const { RECURRING_FREQUENCIES } = require("../models/recurringRuleModel");
const transectionModel = require("../models/transectionModel");
const {
  computeNextRunDate,
  toMonthlyAmount,
  processDueRecurringForUser,
} = require("../services/recurringTransactionScheduler");

const nanoid = customAlphabet("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", 12);

const normalizeDayUtc = (value) => {
  const m = moment.utc(value);
  if (!m.isValid()) return null;
  return m.startOf("day").toDate();
};

const computeSummary = (rules) => {
  let activeCount = 0;
  let pausedCount = 0;
  let completedCount = 0;
  let monthlyIncome = 0;
  let monthlyExpense = 0;
  let totalPostedRuns = 0;
  let upcomingNext30Days = 0;

  const thirtyDaysAhead = moment.utc().add(30, "days").endOf("day").valueOf();

  for (const r of rules) {
    totalPostedRuns += Number(r.runCount) || 0;
    if (r.completed) {
      completedCount += 1;
      continue;
    }
    if (r.isPaused) {
      pausedCount += 1;
      continue;
    }
    activeCount += 1;
    const eq = toMonthlyAmount(r.amount, r.frequency);
    if (r.type === "Income") monthlyIncome += eq;
    else monthlyExpense += eq;

    if (new Date(r.nextRunDate).getTime() <= thirtyDaysAhead) {
      upcomingNext30Days += 1;
    }
  }

  return {
    totalRules: rules.length,
    activeCount,
    pausedCount,
    completedCount,
    monthlyIncome: Math.round(monthlyIncome * 100) / 100,
    monthlyExpense: Math.round(monthlyExpense * 100) / 100,
    netMonthly: Math.round((monthlyIncome - monthlyExpense) * 100) / 100,
    totalPostedRuns,
    upcomingNext30Days,
  };
};

// POST /api/v1/recurring/create
const createRecurringRule = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    if (!expenseAppUserId) {
      return res.status(401).json({ status: "failed", message: "Unauthorized user." });
    }

    const {
      title,
      amount,
      type,
      category,
      refrence = "",
      description = "",
      frequency,
      startDate,
      endDate = null,
      postIfDue = true,
    } = req.body || {};

    const cleanTitle = String(title || "").trim();
    const numericAmount = Number(amount);
    const cleanCategory = String(category || "").trim();

    if (!cleanTitle || cleanTitle.length > 100) {
      return res.status(400).json({
        status: "failed",
        message: "Title is required (max 100 characters).",
      });
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        status: "failed",
        message: "Amount must be a positive number.",
      });
    }
    if (type !== "Income" && type !== "Expense") {
      return res.status(400).json({
        status: "failed",
        message: "Type must be either 'Income' or 'Expense'.",
      });
    }
    if (!cleanCategory) {
      return res.status(400).json({
        status: "failed",
        message: "Category is required.",
      });
    }
    if (!RECURRING_FREQUENCIES.includes(frequency)) {
      return res.status(400).json({
        status: "failed",
        message: `Frequency must be one of: ${RECURRING_FREQUENCIES.join(", ")}.`,
      });
    }

    const start = normalizeDayUtc(startDate || new Date());
    if (!start) {
      return res.status(400).json({ status: "failed", message: "Invalid start date." });
    }

    let end = null;
    if (endDate) {
      end = normalizeDayUtc(endDate);
      if (!end) {
        return res.status(400).json({ status: "failed", message: "Invalid end date." });
      }
      if (end.getTime() < start.getTime()) {
        return res.status(400).json({
          status: "failed",
          message: "End date cannot be earlier than start date.",
        });
      }
    }

    // If user chose NOT to auto-post today even though start date is today/past,
    // push first run to the next cycle cleanly.
    const endOfToday = moment.utc().endOf("day").valueOf();
    let initialNextRun = start;
    if (!postIfDue && start.getTime() <= endOfToday) {
      initialNextRun = computeNextRunDate(start, frequency);
    }

    const rule = await RecurringRuleModel.create({
      recurringId: `RC-${nanoid()}`,
      expenseAppUserId,
      title: cleanTitle,
      amount: Math.round(numericAmount * 100) / 100,
      type,
      category: cleanCategory.slice(0, 80),
      refrence: String(refrence || "").trim().slice(0, 120),
      description: String(description || "").trim().slice(0, 300),
      frequency,
      startDate: start,
      endDate: end,
      nextRunDate: initialNextRun,
    });

    let postedNow = 0;
    if (postIfDue && initialNextRun.getTime() <= endOfToday) {
      postedNow = await processDueRecurringForUser(expenseAppUserId);
    }

    const freshRule = await RecurringRuleModel.findOne({
      recurringId: rule.recurringId,
      expenseAppUserId,
    }).lean();

    return res.status(201).json({
      status: "success",
      message:
        postedNow > 0
          ? `Recurring rule created & ${postedNow} due transaction${postedNow > 1 ? "s" : ""} recorded!`
          : "Recurring rule created successfully!",
      rule: freshRule || rule,
      postedNow,
    });
  } catch (error) {
    console.error("createRecurringRule error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to create recurring rule.",
    });
  }
};

// GET /api/v1/recurring/all
const getAllRecurringRules = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    if (!expenseAppUserId) {
      return res.status(401).json({ status: "failed", message: "Unauthorized user." });
    }

    // Lazy catch-up keeps ledger accurate even if server dyno slept overnight
    const autoPostedCount = await processDueRecurringForUser(expenseAppUserId);

    const rules = await RecurringRuleModel.find({ expenseAppUserId })
      .sort({ completed: 1, isPaused: 1, nextRunDate: 1 })
      .lean();

    return res.status(200).json({
      status: "success",
      autoPostedCount,
      rules,
      summary: computeSummary(rules),
    });
  } catch (error) {
    console.error("getAllRecurringRules error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch recurring rules.",
    });
  }
};

// PUT /api/v1/recurring/:recurringId
const updateRecurringRule = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    const { recurringId } = req.params;

    const rule = await RecurringRuleModel.findOne({ recurringId, expenseAppUserId });
    if (!rule) {
      return res.status(404).json({ status: "failed", message: "Recurring rule not found." });
    }

    const {
      title,
      amount,
      type,
      category,
      refrence,
      description,
      frequency,
      nextRunDate,
      endDate,
    } = req.body || {};

    if (title !== undefined) {
      const cleanTitle = String(title).trim();
      if (!cleanTitle || cleanTitle.length > 100) {
        return res.status(400).json({
          status: "failed",
          message: "Title must be between 1 and 100 characters.",
        });
      }
      rule.title = cleanTitle;
    }

    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({
          status: "failed",
          message: "Amount must be a positive number.",
        });
      }
      rule.amount = Math.round(numericAmount * 100) / 100;
    }

    if (type !== undefined) {
      if (type !== "Income" && type !== "Expense") {
        return res.status(400).json({
          status: "failed",
          message: "Type must be either 'Income' or 'Expense'.",
        });
      }
      rule.type = type;
    }

    if (category !== undefined) {
      const cleanCat = String(category).trim();
      if (!cleanCat) {
        return res.status(400).json({ status: "failed", message: "Category is required." });
      }
      rule.category = cleanCat.slice(0, 80);
    }

    if (refrence !== undefined) rule.refrence = String(refrence).trim().slice(0, 120);
    if (description !== undefined) rule.description = String(description).trim().slice(0, 300);

    if (frequency !== undefined) {
      if (!RECURRING_FREQUENCIES.includes(frequency)) {
        return res.status(400).json({ status: "failed", message: "Invalid frequency." });
      }
      rule.frequency = frequency;
    }

    if (nextRunDate !== undefined) {
      const parsedNext = normalizeDayUtc(nextRunDate);
      if (!parsedNext) {
        return res.status(400).json({ status: "failed", message: "Invalid next run date." });
      }
      rule.nextRunDate = parsedNext;
      rule.completed = false;
    }

    if (endDate !== undefined) {
      if (!endDate) {
        rule.endDate = null;
        rule.completed = false;
      } else {
        const parsedEnd = normalizeDayUtc(endDate);
        if (!parsedEnd) {
          return res.status(400).json({ status: "failed", message: "Invalid end date." });
        }
        if (parsedEnd.getTime() < new Date(rule.startDate).getTime()) {
          return res.status(400).json({
            status: "failed",
            message: "End date cannot be earlier than start date.",
          });
        }
        rule.endDate = parsedEnd;
      }
    }

    await rule.save();

    return res.status(200).json({
      status: "success",
      message: "Recurring rule updated successfully!",
      rule,
    });
  } catch (error) {
    console.error("updateRecurringRule error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update recurring rule.",
    });
  }
};

// PATCH /api/v1/recurring/:recurringId/toggle-pause
const togglePauseRecurringRule = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    const { recurringId } = req.params;

    const rule = await RecurringRuleModel.findOne({ recurringId, expenseAppUserId });
    if (!rule) {
      return res.status(404).json({ status: "failed", message: "Recurring rule not found." });
    }
    if (rule.completed) {
      return res.status(400).json({
        status: "failed",
        message: "This recurring schedule has already reached its end date. Edit the end date to resume.",
      });
    }

    rule.isPaused = !rule.isPaused;
    // When resuming an overdue rule, advance nextRunDate if it fell far behind
    if (!rule.isPaused && new Date(rule.nextRunDate).getTime() < moment.utc().startOf("day").valueOf()) {
      rule.nextRunDate = moment.utc().startOf("day").toDate();
    }
    await rule.save();

    return res.status(200).json({
      status: "success",
      message: rule.isPaused ? "Recurring rule paused." : "Recurring rule resumed!",
      rule,
    });
  } catch (error) {
    console.error("togglePauseRecurringRule error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to toggle recurring rule status.",
    });
  }
};

// PATCH /api/v1/recurring/:recurringId/skip-next
const toggleSkipNextCycle = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    const { recurringId } = req.params;

    const rule = await RecurringRuleModel.findOne({ recurringId, expenseAppUserId });
    if (!rule) {
      return res.status(404).json({ status: "failed", message: "Recurring rule not found." });
    }
    if (rule.completed) {
      return res.status(400).json({
        status: "failed",
        message: "Cannot skip a completed schedule.",
      });
    }

    rule.skipNextCycle = !rule.skipNextCycle;
    await rule.save();

    return res.status(200).json({
      status: "success",
      message: rule.skipNextCycle
        ? "Next occurrence will be skipped automatically."
        : "Skip removed — next occurrence will post normally.",
      rule,
    });
  } catch (error) {
    console.error("toggleSkipNextCycle error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update skip setting.",
    });
  }
};

// POST /api/v1/recurring/:recurringId/run-now
const runRecurringRuleNow = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    const { recurringId } = req.params;

    const rule = await RecurringRuleModel.findOne({ recurringId, expenseAppUserId });
    if (!rule) {
      return res.status(404).json({ status: "failed", message: "Recurring rule not found." });
    }

    const today = moment.utc().startOf("day").toDate();
    const txId = `REC-MAN-${nanoid()}`;

    await transectionModel.create({
      expenseAppUserId,
      transactionId: txId,
      amount: Math.round(Number(rule.amount) * 100) / 100,
      type: rule.type,
      category: rule.category,
      refrence: rule.refrence || `Manual run: ${rule.title}`,
      description: rule.description || `${rule.title} (${rule.frequency} recurring)`,
      date: today,
    });

    rule.lastRunDate = today;
    rule.runCount = (Number(rule.runCount) || 0) + 1;
    await rule.save();

    return res.status(200).json({
      status: "success",
      message: `Recorded ${rule.type.toLowerCase()} transaction for "${rule.title}" today!`,
      transactionId: txId,
      rule,
    });
  } catch (error) {
    console.error("runRecurringRuleNow error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to record recurring transaction now.",
    });
  }
};

// DELETE /api/v1/recurring/:recurringId
const deleteRecurringRule = async (req, res) => {
  try {
    const expenseAppUserId = req.user?.expenseAppUserId;
    const { recurringId } = req.params;

    const deleted = await RecurringRuleModel.findOneAndDelete({
      recurringId,
      expenseAppUserId,
    });
    if (!deleted) {
      return res.status(404).json({ status: "failed", message: "Recurring rule not found." });
    }

    return res.status(200).json({
      status: "success",
      message: "Recurring rule deleted (past transactions remain safe).",
    });
  } catch (error) {
    console.error("deleteRecurringRule error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to delete recurring rule.",
    });
  }
};

module.exports = {
  createRecurringRule,
  getAllRecurringRules,
  updateRecurringRule,
  togglePauseRecurringRule,
  toggleSkipNextCycle,
  runRecurringRuleNow,
  deleteRecurringRule,
};
