const mongoose = require("mongoose");

const investmentHoldingSchema = new mongoose.Schema(
  {
    holdingId: {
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
    schemeCode: {
      type: String,
      required: [true, "AMFI scheme code is required"],
      trim: true,
      match: [/^\d{3,10}$/, "Scheme code must be 3–10 digits"],
    },
    schemeName: {
      type: String,
      required: [true, "Scheme name is required"],
      trim: true,
      maxlength: 200,
    },
    fundHouse: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    units: {
      type: Number,
      required: [true, "Units held is required"],
      min: [0.0001, "Units must be greater than 0"],
    },
    // Stored in INR base ledger currency (converted transparently in UI)
    investedAmount: {
      type: Number,
      required: [true, "Invested amount is required"],
      min: [0, "Invested amount cannot be negative"],
    },
    monthlySip: {
      type: Number,
      default: 0,
      min: [0, "Monthly SIP cannot be negative"],
    },
    sipDay: {
      type: Number,
      default: null,
      min: 1,
      max: 31,
    },
    folioLast4: {
      type: String,
      trim: true,
      maxlength: 4,
      default: "",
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

investmentHoldingSchema.index({ expenseAppUserId: 1, schemeCode: 1 });

const InvestmentHoldingModel = mongoose.model(
  "investment_holdings",
  investmentHoldingSchema
);

module.exports = InvestmentHoldingModel;
