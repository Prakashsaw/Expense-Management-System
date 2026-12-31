const mongoose = require("mongoose");

const ACCOUNT_TYPES = ["bank", "cash", "wallet", "credit_card", "investment", "loan"];
const LIABILITY_TYPES = ["credit_card", "loan"];

const accountSchema = new mongoose.Schema(
  {
    accountId: {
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
    name: {
      type: String,
      required: [true, "Account name is required"],
      trim: true,
      maxlength: [80, "Account name cannot exceed 80 characters"],
    },
    type: {
      type: String,
      enum: ACCOUNT_TYPES,
      required: [true, "Account type is required"],
      default: "bank",
    },
    institution: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },
    last4: {
      type: String,
      trim: true,
      maxlength: 4,
      default: "",
    },
    // Stored in INR base ledger currency (converted transparently in UI per user preference)
    openingBalance: {
      type: Number,
      default: 0,
      min: [0, "Opening balance cannot be negative"],
    },
    // Credit Card specific metadata (optional)
    creditLimit: {
      type: Number,
      default: 0,
      min: [0, "Credit limit cannot be negative"],
    },
    billingDay: {
      type: Number,
      default: null,
      min: 1,
      max: 31,
    },
    dueDay: {
      type: Number,
      default: null,
      min: 1,
      max: 31,
    },
    color: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "#2563eb",
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
  },
  { timestamps: true }
);

accountSchema.index({ expenseAppUserId: 1, isArchived: 1, name: 1 });

accountSchema.statics.ACCOUNT_TYPES = ACCOUNT_TYPES;
accountSchema.statics.LIABILITY_TYPES = LIABILITY_TYPES;

const AccountModel = mongoose.model("accounts", accountSchema);
module.exports = AccountModel;
