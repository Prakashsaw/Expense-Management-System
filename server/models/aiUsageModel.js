const mongoose = require("mongoose");

/**
 * Per-user monthly AI usage tracker for cost control & abuse protection.
 * Shared across Phase 2 AI features (Smart Entry, Receipt OCR, Ask ExpensePro).
 * Zero prompts, transaction text, or PII are ever stored here — counts only!
 */
const aiUsageSchema = new mongoose.Schema(
  {
    expenseAppUserId: {
      type: String,
      required: true,
      index: true,
    },
    monthKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
    },
    smartEntryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    ocrCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    chatCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    pdfCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    fallbackCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastProviderUsed: {
      type: String,
      default: "",
      maxlength: 30,
    },
  },
  { timestamps: true }
);

aiUsageSchema.index({ expenseAppUserId: 1, monthKey: 1 }, { unique: true });

const AiUsageModel = mongoose.model("ai_usages", aiUsageSchema);

module.exports = AiUsageModel;
