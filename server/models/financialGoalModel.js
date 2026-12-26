const mongoose = require("mongoose");

const financialGoalSchema = new mongoose.Schema(
  {
    goalId: {
      type: String,
      required: true,
      unique: true,
    },
    expenseAppUserId: {
      type: String,
      required: true,
      index: true,
    },
    goalName: {
      type: String,
      required: [true, "Goal name is required"],
      trim: true,
    },
    targetAmount: {
      type: Number,
      required: [true, "Target amount is required"],
      min: [1, "Target amount must be greater than 0"],
    },
    currentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    deadline: {
      type: Date,
      default: null,
    },
    category: {
      type: String,
      default: "General",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    isCompleted: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

financialGoalSchema.index({ expenseAppUserId: 1, isActive: 1, createdAt: -1 });

const financialGoalModel = mongoose.model("financialgoals", financialGoalSchema);
module.exports = financialGoalModel;
