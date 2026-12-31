const cron = require("node-cron");
const mongoose = require("mongoose");
const moment = require("moment");
const crypto = require("crypto");
const RecurringRuleModel = require("../models/recurringRuleModel");
const transectionModel = require("../models/transectionModel");
const {
  recordSchedulerStart,
  recordSchedulerSuccess,
  recordSchedulerError,
} = require("./schedulerHealthStore");

const MAX_CATCHUP_CYCLES_PER_RUN = 12;

/**
 * Computes the next scheduled occurrence date cleanly (handles month-end dates like Jan 31 -> Feb 28).
 */
const computeNextRunDate = (fromDate, frequency) => {
  const m = moment.utc(fromDate).startOf("day");
  switch (frequency) {
    case "Daily":
      return m.add(1, "day").toDate();
    case "Weekly":
      return m.add(1, "week").toDate();
    case "Bi-weekly":
      return m.add(2, "weeks").toDate();
    case "Monthly":
      return m.add(1, "month").toDate();
    case "Quarterly":
      return m.add(3, "months").toDate();
    case "Yearly":
      return m.add(1, "year").toDate();
    default:
      return m.add(1, "month").toDate();
  }
};

/**
 * Normalizes any recurring rule amount into its approximate monthly equivalent for KPI cards.
 */
const toMonthlyAmount = (amount, frequency) => {
  const n = Number(amount) || 0;
  switch (frequency) {
    case "Daily":
      return n * 30;
    case "Weekly":
      return (n * 52) / 12;
    case "Bi-weekly":
      return (n * 26) / 12;
    case "Monthly":
      return n;
    case "Quarterly":
      return n / 3;
    case "Yearly":
      return n / 12;
    default:
      return n;
  }
};

/**
 * Deterministic idempotent transactionId per (recurringId, dueDate) so concurrent cron
 * ticks or restarts can NEVER double-post the same scheduled occurrence.
 */
const buildScheduledTransactionId = (recurringId, dueDate) => {
  const dayKey = moment.utc(dueDate).format("YYYYMMDD");
  const digest = crypto
    .createHash("sha256")
    .update(`${recurringId}:${dayKey}`)
    .digest("hex")
    .slice(0, 12);
  return `REC-${dayKey}-${digest}`;
};

/**
 * Processes all due cycles for a single recurring rule safely & idempotently.
 */
const processSingleRule = async (rule, nowUtcEndOfToday) => {
  if (!rule || rule.isPaused || rule.completed) return 0;

  let posted = 0;
  let guard = 0;

  while (guard < MAX_CATCHUP_CYCLES_PER_RUN) {
    guard += 1;

    const current = await RecurringRuleModel.findOne({
      recurringId: rule.recurringId,
      expenseAppUserId: rule.expenseAppUserId,
      isPaused: false,
      completed: false,
    });

    if (!current) break;

    const dueTime = new Date(current.nextRunDate).getTime();
    if (dueTime > nowUtcEndOfToday.getTime()) break;

    // Respect optional endDate
    if (current.endDate && dueTime > moment.utc(current.endDate).endOf("day").valueOf()) {
      current.completed = true;
      current.isPaused = true;
      await current.save();
      break;
    }

    const dueDate = moment.utc(current.nextRunDate).startOf("day").toDate();
    const nextDate = computeNextRunDate(dueDate, current.frequency);
    const exceedsEnd =
      current.endDate &&
      nextDate.getTime() > moment.utc(current.endDate).endOf("day").valueOf();

    // Atomic state advance prevents race-condition duplicate processing
    const locked = await RecurringRuleModel.findOneAndUpdate(
      {
        _id: current._id,
        isPaused: false,
        completed: false,
        nextRunDate: current.nextRunDate,
      },
      {
        $set: {
          nextRunDate: nextDate,
          skipNextCycle: false,
          ...(current.skipNextCycle ? {} : { lastRunDate: dueDate }),
          ...(exceedsEnd ? { completed: true, isPaused: true } : {}),
        },
        ...(current.skipNextCycle ? {} : { $inc: { runCount: 1 } }),
      },
      { new: true }
    );

    if (!locked) {
      // Another worker/request already processed this occurrence
      break;
    }

    // If user requested to skip this single cycle, do not insert a transaction
    if (current.skipNextCycle) {
      continue;
    }

    const txId = buildScheduledTransactionId(current.recurringId, dueDate);

    // Final duplicate safeguard via unique transactionId
    const exists = await transectionModel.exists({ transactionId: txId });
    if (!exists) {
      await transectionModel.create({
        expenseAppUserId: current.expenseAppUserId,
        transactionId: txId,
        amount: Math.round(Number(current.amount) * 100) / 100,
        type: current.type,
        category: current.category,
        refrence: current.refrence || `Auto: ${current.title}`,
        description: current.description || `${current.title} (${current.frequency} recurring)`,
        date: dueDate,
      });
      posted += 1;
    }
  }

  return posted;
};

/**
 * Lazy catch-up for a specific authenticated user (ensures fresh state even if a free
 * Render dyno slept across midnight).
 */
const processDueRecurringForUser = async (expenseAppUserId) => {
  if (!expenseAppUserId || mongoose.connection.readyState !== 1) return 0;

  const endOfToday = moment.utc().endOf("day").toDate();
  const dueRules = await RecurringRuleModel.find({
    expenseAppUserId,
    isPaused: false,
    completed: false,
    nextRunDate: { $lte: endOfToday },
  }).lean();

  let totalPosted = 0;
  for (const rule of dueRules) {
    try {
      totalPosted += await processSingleRule(rule, endOfToday);
    } catch (err) {
      console.error(`Recurring rule error (${rule.recurringId}):`, err.message);
    }
  }
  return totalPosted;
};

/**
 * Scheduled job processing due recurring rules for all users.
 */
const processAllDueRecurringRules = async () => {
  const startedAt = recordSchedulerStart("recurringTransactionScheduler");
  try {
    if (mongoose.connection.readyState !== 1) {
      console.warn(
        `Skipping recurring check: MongoDB not connected (readyState=${mongoose.connection.readyState})`
      );
      return 0;
    }

    const endOfToday = moment.utc().endOf("day").toDate();
    const dueRules = await RecurringRuleModel.find({
      isPaused: false,
      completed: false,
      nextRunDate: { $lte: endOfToday },
    }).lean();

    let totalPosted = 0;
    for (const rule of dueRules) {
      try {
        totalPosted += await processSingleRule(rule, endOfToday);
      } catch (err) {
        console.error(`Recurring cron error (${rule.recurringId}):`, err.message);
      }
    }

    if (dueRules.length > 0) {
      console.log(
        `Recurring transactions check done: checked=${dueRules.length}, posted=${totalPosted}`
      );
    }
    recordSchedulerSuccess("recurringTransactionScheduler", startedAt, {
      checkedRules: dueRules.length,
      posted: totalPosted,
    });
    return totalPosted;
  } catch (err) {
    console.error("Recurring transactions scheduler error:", err.message);
    recordSchedulerError("recurringTransactionScheduler", startedAt, err);
    return 0;
  }
};

/**
 * Initializes the hourly recurring transaction scheduler (offset to :15 past each hour).
 */
const initializeRecurringScheduler = () => {
  cron.schedule("15 * * * *", () => {
    processAllDueRecurringRules();
  });

  // Gentle initial catch-up 15s after server boot
  setTimeout(() => {
    processAllDueRecurringRules();
  }, 15000);

  console.log("Recurring transactions scheduler initialized (runs hourly at :15)");
};

module.exports = {
  computeNextRunDate,
  toMonthlyAmount,
  buildScheduledTransactionId,
  processSingleRule,
  processDueRecurringForUser,
  processAllDueRecurringRules,
  initializeRecurringScheduler,
};
