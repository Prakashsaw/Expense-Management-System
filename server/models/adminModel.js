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
    // Two-Factor Authentication (TOTP Authenticator App + single-use Backup Codes)
    totpEnabled: {
      type: Boolean,
      default: false,
    },
    totpSecretEncrypted: {
      type: String,
      default: null,
    },
    pendingTotpSecretEncrypted: {
      type: String,
      default: null,
    },
    totpEnabledAt: {
      type: Date,
      default: null,
    },
    lastUsedTotpStep: {
      type: Number,
      default: null,
    },
    backupCodes: [
      {
        codeHash: { type: String, required: true },
        used: { type: Boolean, default: false },
        usedAt: { type: Date, default: null },
      },
    ],
    // Brute-force lockout tracking (Step 1 & Step 2)
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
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
