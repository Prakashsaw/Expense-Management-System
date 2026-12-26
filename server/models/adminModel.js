const mongoose = require("mongoose");

const adminSchema = new mongoose.Schema(
  {
    adminId: {
      type: String,
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    adminKey: {
      type: String,
      default: undefined,
    },
    name: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      default: "Not Provided",
    },
    phoneCountryCode: {
      type: String,
      default: "+91",
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    isRequestApproved: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    role: {
      type: String,
      enum: ["ADMIN", "SUPER_ADMIN"],
      default: "ADMIN",
    },
    deactivationRequest: {
      isPending: { type: Boolean, default: false },
      reason: { type: String, default: "" },
      requestedAt: { type: Date, default: null },
      reviewedAt: { type: Date, default: null },
      reviewedBy: { type: String, default: null },
    },
    lastLogin: {
      type: Date,
    },
  },
  { timestamps: true }
);

adminSchema.index(
  { adminKey: 1 },
  { unique: true, partialFilterExpression: { adminKey: { $type: "string" } } }
);

const adminModel = mongoose.model("admins", adminSchema);
module.exports = adminModel;
