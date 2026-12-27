const mongoose = require("mongoose");

const productAnnouncementBatchSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    customIntro: {
      type: String,
      default: "",
      trim: true,
    },
    requestedCount: {
      type: Number,
      required: true,
    },
    sentCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    sentDateIST: {
      type: String, // YYYY-MM-DD in IST (+05:30)
      required: true,
      index: true,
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
    isTestPreview: {
      type: Boolean,
      default: false,
    },
    sentBy: {
      adminId: { type: String, required: true },
      name: { type: String, default: "Super Admin" },
      email: { type: String, default: "" },
    },
  },
  { timestamps: true }
);

const ProductAnnouncementBatchModel = mongoose.model(
  "productannouncementbatches",
  productAnnouncementBatchSchema
);

module.exports = ProductAnnouncementBatchModel;
