const mongoose = require("mongoose");

/**
 * Append-only Immutable Admin & Super Admin Audit Log.
 * Records WHO did WHAT, WHEN, TARGET, IP/UA, and sanitized before/after diffs.
 * Mongoose hooks block updates and deletes to guarantee tamper resistance.
 */
const adminAuditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: String,
      required: true,
      index: true,
    },
    actorName: {
      type: String,
      default: "",
      maxlength: 120,
    },
    actorEmail: {
      type: String,
      required: true,
      index: true,
      maxlength: 160,
    },
    actorRole: {
      type: String,
      enum: ["ADMIN", "SUPER_ADMIN", "SYSTEM"],
      default: "ADMIN",
      index: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
      maxlength: 80,
    },
    targetType: {
      type: String,
      enum: [
        "admin",
        "user",
        "contact_message",
        "announcement",
        "feature_flag",
        "session",
        "system",
        "audit_log",
      ],
      required: true,
      index: true,
    },
    targetId: {
      type: String,
      default: "",
      maxlength: 160,
      index: true,
    },
    targetLabel: {
      type: String,
      default: "",
      maxlength: 200,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      default: "",
      maxlength: 100,
    },
    userAgent: {
      type: String,
      default: "",
      maxlength: 260,
    },
    status: {
      type: String,
      enum: ["SUCCESS", "FAILURE"],
      default: "SUCCESS",
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// Compound indexes for fast paginated filtering
adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ actorId: 1, createdAt: -1 });
adminAuditLogSchema.index({ action: 1, createdAt: -1 });
adminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });

// Enforce immutability — audit entries are strictly append-only
const blockMutation = function (next) {
  next(new Error("Admin audit logs are immutable and cannot be modified or deleted."));
};

adminAuditLogSchema.pre("updateOne", blockMutation);
adminAuditLogSchema.pre("updateMany", blockMutation);
adminAuditLogSchema.pre("findOneAndUpdate", blockMutation);
adminAuditLogSchema.pre("replaceOne", blockMutation);
adminAuditLogSchema.pre("deleteOne", blockMutation);
adminAuditLogSchema.pre("deleteMany", blockMutation);
adminAuditLogSchema.pre("findOneAndDelete", blockMutation);
adminAuditLogSchema.pre("findOneAndRemove", blockMutation);

const AdminAuditLogModel = mongoose.model("admin_audit_logs", adminAuditLogSchema);

module.exports = AdminAuditLogModel;
