const mongoose = require("mongoose");

const RECURRING_FREQUENCIES = [
  "Daily",
  "Weekly",
  "Bi-weekly",
  "Monthly",
  "Quarterly",
  "Yearly",
];

const recurringRuleSchema = new mongoose.Schema(
  {
    recurringId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    expenseAppUserId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [100, "Title cannot exceed 100 characters"],
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0.01, "Amount must be greater than zero"],
    },
    type: {
      type: String,
      enum: ["Income", "Expense"],
      required: [true, "Type is required"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      maxlength: [80, "Category cannot exceed 80 characters"],
    },
    refrence: {
      type: String,
      trim: true,
      maxlength: [120, "Reference cannot exceed 120 characters"],
      default: "",
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, "Description cannot exceed 300 characters"],
      default: "",
    },
    frequency: {
      type: String,
      enum: RECURRING_FREQUENCIES,
      required: [true, "Frequency is required"],
    },
    startDate: {
      type: Date,
      required: [true, "Start date is required"],
    },
    endDate: {
      type: Date,
      default: null,
    },
    nextRunDate: {
      type: Date,
      required: true,
      index: true,
    },
    lastRunDate: {
      type: Date,
      default: null,
    },
    runCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    skipNextCycle: {
      type: Boolean,
      default: false,
    },
    isPaused: {
      type: Boolean,
      default: false,
    },
    completed: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

recurringRuleSchema.index({ isPaused: 1, completed: 1, nextRunDate: 1 });
recurringRuleSchema.index({ expenseAppUserId: 1, isPaused: 1, nextRunDate: 1 });

const RecurringRuleModel = mongoose.model("recurring_rules", recurringRuleSchema);

module.exports = RecurringRuleModel;
module.exports.RECURRING_FREQUENCIES = RECURRING_FREQUENCIES;
