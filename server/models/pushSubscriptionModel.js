const mongoose = require("mongoose");

const pushSubscriptionSchema = new mongoose.Schema(
  {
    expenseAppUserId: {
      type: String,
      required: true,
      index: true,
    },
    endpoint: {
      type: String,
      required: true,
      trim: true,
    },
    endpointHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    keys: {
      p256dh: {
        type: String,
        required: true,
      },
      auth: {
        type: String,
        required: true,
      },
    },
    deviceLabel: {
      type: String,
      default: "Browser Device",
      maxlength: 120,
    },
    preferences: {
      budgetAlerts: { type: Boolean, default: true },
      billReminders: { type: Boolean, default: true },
      groupExpenses: { type: Boolean, default: true },
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastSuccessAt: {
      type: Date,
      default: null,
    },
    lastFailureAt: {
      type: Date,
      default: null,
    },
    failureCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

pushSubscriptionSchema.index({ expenseAppUserId: 1, isActive: 1 });

const PushSubscriptionModel = mongoose.model(
  "push_subscriptions",
  pushSubscriptionSchema
);

module.exports = PushSubscriptionModel;
