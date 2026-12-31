const mongoose = require("mongoose");

/**
 * Per-user learned merchant cleanup & auto-categorization rules.
 * Tier 2 of Feature 2.3 pipeline (overrides built-in dictionary & avoids repeat AI calls).
 * Stores ONLY sanitized merchant patterns — never bank account numbers, OTPs, or PII.
 */
const merchantRuleSchema = new mongoose.Schema(
  {
    expenseAppUserId: {
      type: String,
      required: true,
      index: true,
    },
    rawKey: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 80,
    },
    cleanMerchant: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    type: {
      type: String,
      enum: ["Income", "Expense"],
      default: "Expense",
    },
    hitCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

merchantRuleSchema.index({ expenseAppUserId: 1, rawKey: 1 }, { unique: true });

const MerchantRuleModel = mongoose.model("merchant_rules", merchantRuleSchema);

module.exports = MerchantRuleModel;
