const mongoose = require("mongoose");

const adminLoginOtpSchema = new mongoose.Schema(
  {
    challengeId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    adminId: {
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
    method: {
      type: String,
      enum: ["EMAIL_OTP", "TOTP"],
      required: true,
    },
    // Only populated for EMAIL_OTP challenges (HMAC-SHA256 hash — never plaintext)
    otpHash: {
      type: String,
      default: null,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    resendCount: {
      type: Number,
      default: 0,
    },
    lastSentAt: {
      type: Date,
      default: null,
    },
    ipAddress: {
      type: String,
      default: "Unknown",
    },
    userAgent: {
      type: String,
      default: "Unknown",
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 }, // MongoDB TTL auto-cleanup
    },
  },
  { timestamps: true }
);

const AdminLoginOtpModel = mongoose.model("adminloginotps", adminLoginOtpSchema);
module.exports = AdminLoginOtpModel;
