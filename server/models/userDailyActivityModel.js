const mongoose = require("mongoose");

/**
 * Privacy-safe Daily Active User (DAU) telemetry.
 * Stores exactly ONE lightweight document per (IST dayKey, expenseAppUserId).
 * Contains ZERO emails, names, phone numbers, transaction amounts, or notes.
 * Auto-expires after 400 days to keep MongoDB Atlas M0 storage compact forever.
 */
const userDailyActivitySchema = new mongoose.Schema(
  {
    dayKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    expenseAppUserId: {
      type: String,
      required: true,
    },
    provider: {
      type: String,
      enum: ["EMAIL", "GOOGLE"],
      default: "EMAIL",
    },
    hitCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    firstSeenAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
      index: { expireAfterSeconds: 400 * 24 * 60 * 60 },
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

userDailyActivitySchema.index({ dayKey: 1, expenseAppUserId: 1 }, { unique: true });
userDailyActivitySchema.index({ expenseAppUserId: 1, dayKey: -1 });
userDailyActivitySchema.index({ dayKey: -1, provider: 1 });

const UserDailyActivityModel = mongoose.model(
  "user_daily_activities",
  userDailyActivitySchema
);

module.exports = UserDailyActivityModel;
