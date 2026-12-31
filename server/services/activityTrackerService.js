const UserDailyActivityModel = require("../models/userDailyActivityModel");

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const WRITE_COOLDOWN_MS = 10 * 60 * 1000; // Max 1 DB upsert per user every 10 minutes
const MAX_CACHE_ENTRIES = 5000;

// In-memory throttle map: `${dayKey}:${userId}` -> lastWriteEpochMs
const lastRecordedMap = new Map();

/**
 * Formats any Date/timestamp into an IST calendar day string (YYYY-MM-DD).
 */
const toIstDayKey = (input = Date.now()) => {
  const ms = input instanceof Date ? input.getTime() : Number(input) || Date.now();
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
};

/**
 * Generates an inclusive array of YYYY-MM-DD keys between startKey and endKey.
 */
const listDayKeysInRange = (startKey, endKey) => {
  const keys = [];
  const start = new Date(`${startKey}T00:00:00.000Z`);
  const end = new Date(`${endKey}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return keys;
  }
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 370) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return keys;
};

/**
 * Converts an IST YYYY-MM-DD day key to UTC start/end Date bounds for MongoDB queries.
 */
const istDayRangeToUtcBounds = (startKey, endKey) => {
  const startUtc = new Date(`${startKey}T00:00:00.000+05:30`);
  const endUtc = new Date(`${endKey}T23:59:59.999+05:30`);
  return { startUtc, endUtc };
};

const pruneThrottleMap = () => {
  if (lastRecordedMap.size <= MAX_CACHE_ENTRIES) return;
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [key, ts] of lastRecordedMap.entries()) {
    if (ts < cutoff) lastRecordedMap.delete(key);
  }
  if (lastRecordedMap.size > MAX_CACHE_ENTRIES) {
    lastRecordedMap.clear();
  }
};

/**
 * Fire-and-forget, throttled DAU heartbeat recorder.
 * Adds 0 ms latency to user requests and minimizes MongoDB Atlas M0 writes.
 */
const recordUserActivity = (expenseAppUserId, provider = "EMAIL") => {
  if (!expenseAppUserId) return;
  const dayKey = toIstDayKey();
  const cacheKey = `${dayKey}:${expenseAppUserId}`;
  const now = Date.now();
  const prevTs = lastRecordedMap.get(cacheKey);

  if (prevTs && now - prevTs < WRITE_COOLDOWN_MS) {
    return;
  }

  lastRecordedMap.set(cacheKey, now);
  pruneThrottleMap();

  const normalizedProvider = provider === "GOOGLE" ? "GOOGLE" : "EMAIL";
  const nowDate = new Date(now);

  UserDailyActivityModel.updateOne(
    { dayKey, expenseAppUserId: String(expenseAppUserId) },
    {
      $setOnInsert: {
        firstSeenAt: nowDate,
        provider: normalizedProvider,
      },
      $set: {
        lastSeenAt: nowDate,
      },
      $inc: {
        hitCount: 1,
      },
    },
    { upsert: true }
  ).catch((err) => {
    // Allow retry on next request if write failed transiently
    lastRecordedMap.delete(cacheKey);
    console.error("[ActivityTracker] Failed to upsert daily activity:", err.message);
  });
};

module.exports = {
  toIstDayKey,
  listDayKeysInRange,
  istDayRangeToUtcBounds,
  recordUserActivity,
};
