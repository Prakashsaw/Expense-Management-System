const mongoose = require("mongoose");

/**
 * Isolated Admin / Super Admin refresh token store.
 * Stores ONLY the SHA-256 hash of each CSPRNG refresh token — never the raw value.
 * TTL index on `expiresAt` automatically removes expired records from MongoDB.
 */
const adminRefreshTokenSchema = new mongoose.Schema(
  {
    tokenHash: {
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
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
    isRevoked: {
      type: Boolean,
      default: false,
      index: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    replacedByTokenHash: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: "",
      maxlength: 300,
    },
    ip: {
      type: String,
      default: "",
      maxlength: 100,
    },
  },
  { timestamps: true }
);

const AdminRefreshTokenModel = mongoose.model(
  "admin_refresh_tokens",
  adminRefreshTokenSchema
);

module.exports = AdminRefreshTokenModel;
