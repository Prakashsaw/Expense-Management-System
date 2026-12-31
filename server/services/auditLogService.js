const AdminAuditLogModel = require("../models/adminAuditLogModel");

const SENSITIVE_KEY_PATTERN =
  /password|adminkey|token|secret|otp|backupcode|authorization|cookie|apikey|vapid|privatekey|hash|salt/i;

/**
 * Recursively strips any sensitive keys and truncates oversized strings
 * so secrets, OTPs, tokens, or passwords can NEVER land in audit metadata.
 */
const sanitizeMetadata = (value, depth = 0) => {
  if (depth > 4) return "[Truncated]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > 400 ? `${value.slice(0, 400)}…` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeMetadata(item, depth + 1));
  }
  if (typeof value === "object") {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        clean[key] = "[REDACTED]";
      } else {
        clean[key] = sanitizeMetadata(val, depth + 1);
      }
    }
    return clean;
  }
  return String(value);
};

/**
 * Extracts client IP safely (supports Render reverse proxy `trust proxy: 1`).
 */
const getClientIp = (req) => {
  if (!req) return "";
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 100);
  }
  return String(req.ip || req.socket?.remoteAddress || "").slice(0, 100);
};

/**
 * Neutralizes CSV formula-injection payloads (OWASP recommendation).
 */
const toSafeCsvCell = (raw) => {
  const str = raw === null || raw === undefined ? "" : String(raw);
  const needsPrefix = /^[=+\-@\t\r]/.test(str);
  const safe = needsPrefix ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

/**
 * Non-blocking append-only audit logger.
 * Never throws so an audit write issue cannot break login or governance routes.
 */
const logAdminAction = async ({
  req = null,
  actor = null,
  action,
  targetType,
  targetId = "",
  targetLabel = "",
  metadata = {},
  status = "SUCCESS",
}) => {
  try {
    const resolvedActor = actor || req?.admin || {};
    const actorId = String(resolvedActor.adminId || "SYSTEM").slice(0, 120);
    const actorEmail = String(resolvedActor.email || "system@expensepro.local").slice(0, 160);
    const actorName = String(resolvedActor.name || "").slice(0, 120);
    const rawRole = String(resolvedActor.role || "ADMIN").toUpperCase();
    const actorRole = ["ADMIN", "SUPER_ADMIN", "SYSTEM"].includes(rawRole)
      ? rawRole
      : "ADMIN";

    const ua = req?.headers?.["user-agent"]
      ? String(req.headers["user-agent"]).slice(0, 260)
      : "";

    await AdminAuditLogModel.create({
      actorId,
      actorName,
      actorEmail,
      actorRole,
      action: String(action || "UNKNOWN_ACTION").slice(0, 80),
      targetType,
      targetId: String(targetId || "").slice(0, 160),
      targetLabel: String(targetLabel || "").slice(0, 200),
      metadata: sanitizeMetadata(metadata || {}),
      ipAddress: getClientIp(req),
      userAgent: ua,
      status: status === "FAILURE" ? "FAILURE" : "SUCCESS",
    });
  } catch (err) {
    console.error("[AdminAuditLog] Failed to record audit entry:", err.message);
  }
};

module.exports = {
  logAdminAction,
  sanitizeMetadata,
  getClientIp,
  toSafeCsvCell,
};
