/**
 * Lightweight in-memory cron scheduler heartbeat registry.
 * Surfaces real last-run status, duration, counts, and sanitized errors
 * in the Admin System Health dashboard with zero database write overhead.
 */
const SCHEDULER_META = {
  billReminderScheduler: {
    label: "Bill Reminder Scheduler",
    schedule: "Hourly (0 * * * *)",
    purpose: "Checks unpaid bills due in 7d/1d/0d and sends email + Web Push alerts.",
  },
  accountDeletionScheduler: {
    label: "Account Deletion Scheduler",
    schedule: "Daily 09:00 AM IST",
    purpose: "Sends daily deletion reminders and permanently purges expired 7-day requests.",
  },
  recurringTransactionScheduler: {
    label: "Recurring Transactions Scheduler",
    schedule: "Hourly at :15",
    purpose: "Posts due recurring rules idempotently across users.",
  },
};

const heartbeats = new Map();

const ensureEntry = (name) => {
  if (!heartbeats.has(name)) {
    heartbeats.set(name, {
      name,
      ...(SCHEDULER_META[name] || { label: name, schedule: "Custom", purpose: "" }),
      status: "IDLE",
      lastStartedAt: null,
      lastCompletedAt: null,
      lastDurationMs: null,
      lastSummary: null,
      lastError: null,
      runCount: 0,
      errorCount: 0,
    });
  }
  return heartbeats.get(name);
};

// Pre-seed known schedulers so UI displays them even right after server boot
Object.keys(SCHEDULER_META).forEach(ensureEntry);

const recordSchedulerStart = (name) => {
  const entry = ensureEntry(name);
  entry.status = "RUNNING";
  entry.lastStartedAt = new Date().toISOString();
  return Date.now();
};

const recordSchedulerSuccess = (name, startedMs = null, summary = null) => {
  const entry = ensureEntry(name);
  const now = Date.now();
  entry.status = "OK";
  entry.lastCompletedAt = new Date(now).toISOString();
  entry.lastDurationMs = startedMs ? Math.max(0, now - startedMs) : null;
  entry.lastSummary = summary || null;
  entry.lastError = null;
  entry.runCount += 1;
};

const recordSchedulerError = (name, startedMs = null, err = null) => {
  const entry = ensureEntry(name);
  const now = Date.now();
  entry.status = "ERROR";
  entry.lastCompletedAt = new Date(now).toISOString();
  entry.lastDurationMs = startedMs ? Math.max(0, now - startedMs) : null;
  entry.lastError = err
    ? String(err.message || err).slice(0, 220)
    : "Unknown scheduler error";
  entry.runCount += 1;
  entry.errorCount += 1;
};

const getSchedulerHeartbeats = () => Array.from(heartbeats.values());

module.exports = {
  recordSchedulerStart,
  recordSchedulerSuccess,
  recordSchedulerError,
  getSchedulerHeartbeats,
};
