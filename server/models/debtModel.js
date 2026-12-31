const mongoose = require("mongoose");

const DEBT_TYPES = [
  "credit_card",
  "personal_loan",
  "home_loan",
  "car_loan",
  "education_loan",
  "other",
];

const debtSchema = new mongoose.Schema(
  {
    debtId: {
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
      required: [true, "Debt name is required"],
      trim: true,
      maxlength: [80, "Name cannot exceed 80 characters"],
    },
    type: {
      type: String,
      enum: DEBT_TYPES,
      default: "personal_loan",
    },
    // Stored in INR ledger base currency (converted transparently in UI)
    balance: {
      type: Number,
      required: [true, "Outstanding balance is required"],
      min: [0, "Balance cannot be negative"],
    },
    interestRateAnnual: {
      type: Number,
      required: [true, "Annual interest rate (%) is required"],
      min: [0, "Interest rate cannot be negative"],
      max: [100, "Interest rate cannot exceed 100%"],
    },
    minimumPayment: {
      type: Number,
      required: [true, "Monthly EMI / minimum payment is required"],
      min: [1, "Monthly payment must be greater than 0"],
    },
    dueDay: {
      type: Number,
      default: null,
      min: 1,
      max: 31,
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

debtSchema.index({ expenseAppUserId: 1, createdAt: -1 });
debtSchema.statics.DEBT_TYPES = DEBT_TYPES;

const DebtModel = mongoose.model("debts", debtSchema);
module.exports = DebtModel;
