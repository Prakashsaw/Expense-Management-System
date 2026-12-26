const mongoose = require("mongoose");

const accountDeletionRequestSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
    },
    expenseAppUserId: {
      type: String,
      required: true,
      index: true,
    },
    userEmail: {
      type: String,
      required: true,
    },
    userName: {
      type: String,
      default: "User",
    },
    authProvider: {
      type: String,
      enum: ["EMAIL", "GOOGLE"],
      default: "EMAIL",
    },
    reason: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "CANCELLED", "COMPLETED"],
      default: "PENDING",
      index: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    scheduledDeletionAt: {
      type: Date,
      required: true,
      index: true,
    },
    lastReminderSentDate: {
      type: String, // "YYYY-MM-DD" in IST to prevent duplicate daily emails
      default: null,
    },
    remindersSentCount: {
      type: Number,
      default: 0,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

accountDeletionRequestSchema.index({ expenseAppUserId: 1, status: 1 });

const AccountDeletionRequestModel = mongoose.model(
  "accountdeletionrequests",
  accountDeletionRequestSchema
);

module.exports = AccountDeletionRequestModel;
