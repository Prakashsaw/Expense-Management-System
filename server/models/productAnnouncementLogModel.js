const mongoose = require("mongoose");

const productAnnouncementLogSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    expenseAppUserId: {
      type: String,
      default: null,
    },
    userName: {
      type: String,
      default: "User",
    },
    authProvider: {
      type: String,
      enum: ["EMAIL", "GOOGLE", "MANUAL", "SUBSCRIBER"],
      default: "EMAIL",
    },
    sendType: {
      type: String,
      enum: ["BATCH", "SELECTED"],
      default: "BATCH",
      index: true,
    },
    countsTowardCooldown: {
      type: Boolean,
      default: true,
    },
    subject: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["SENT", "FAILED"],
      required: true,
      index: true,
    },
    errorMessage: {
      type: String,
      default: "",
    },
    sentDateIST: {
      type: String, // YYYY-MM-DD in IST (+05:30)
      required: true,
      index: true,
    },
    sentAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    sentBy: {
      adminId: { type: String, required: true },
      name: { type: String, default: "Super Admin" },
      email: { type: String, default: "" },
    },
  },
  { timestamps: true }
);

productAnnouncementLogSchema.index({ email: 1, status: 1, sentAt: -1 });

const ProductAnnouncementLogModel = mongoose.model(
  "productannouncementlogs",
  productAnnouncementLogSchema
);

module.exports = ProductAnnouncementLogModel;
