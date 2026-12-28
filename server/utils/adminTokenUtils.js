const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const adminModel = require("../models/adminModel");
const AdminRefreshTokenModel = require("../models/adminRefreshTokenModel");

const DEFAULT_ACCESS_EXPIRY = "30m";
const DEFAULT_REFRESH_EXPIRY = "7d";
const DEFAULT_ACCESS_MS = 30 * 60 * 1000;
const DEFAULT_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Parses a duration string like "30s", "1m", "30m", "1h", "7d", "2w", or numeric seconds
 * into milliseconds. Falls back safely if malformed.
 */
const parseDurationToMs = (value, fallbackMs = DEFAULT_ACCESS_MS) => {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.round(value * 1000);
  }
  if (typeof value !== "string") return fallbackMs;

  const trimmed = value.trim();
  if (!trimmed) return fallbackMs;

  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    return secs > 0 ? secs * 1000 : fallbackMs;
  }

  const match = trimmed.match(/^(\d+)\s*(ms|s|m|h|d|w)$/i);
  if (!match) return fallbackMs;

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return fallbackMs;

  const unit = match[2].toLowerCase();
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] || 1000);
};

const getAdminTokenConfig = () => {
  const rawAccess = (process.env.ADMIN_ACCESS_TOKEN_EXPIRY || DEFAULT_ACCESS_EXPIRY).trim();
  const rawRefresh = (process.env.ADMIN_REFRESH_TOKEN_EXPIRY || DEFAULT_REFRESH_EXPIRY).trim();

  const accessTokenMs = parseDurationToMs(rawAccess, DEFAULT_ACCESS_MS);
  const refreshTokenMs = parseDurationToMs(rawRefresh, DEFAULT_REFRESH_MS);

  // Use normalized seconds for jwt.sign so any env format ("30s", "1m", "30m", "90") works reliably
  const accessTokenExpiresInSeconds = Math.max(1, Math.floor(accessTokenMs / 1000));

  return {
    accessTokenExpiry: rawAccess,
    refreshTokenExpiry: rawRefresh,
    accessTokenMs,
    refreshTokenMs,
    accessTokenExpiresInSeconds,
  };
};

const hashRefreshToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

const getRequestIp = (req) => {
  const fwd = req?.headers?.["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) return fwd.split(",")[0].trim();
  return req?.ip || req?.socket?.remoteAddress || "";
};

const getRequestUserAgent = (req) =>
  String(req?.headers?.["user-agent"] || "").slice(0, 300);

/**
 * Signs a short-lived Admin/Super Admin JWT access token.
 */
const generateAdminAccessToken = (admin, tfaMethod = "TOTP") => {
  const config = getAdminTokenConfig();
  const adminRole = admin.role || "ADMIN";

  const token = jwt.sign(
    {
      adminId: admin.adminId,
      role: adminRole,
      tfaVerified: true,
      tfaMethod,
    },
    process.env.JWT_SECRETE_KEY,
    { expiresIn: config.accessTokenExpiresInSeconds }
  );

  const accessTokenExpiresAt = new Date(
    Date.now() + config.accessTokenExpiresInSeconds * 1000
  ).toISOString();

  return {
    token,
    accessTokenExpiresIn: config.accessTokenExpiry,
    accessTokenExpiresInSeconds: config.accessTokenExpiresInSeconds,
    accessTokenExpiresAt,
  };
};

/**
 * Issues a cryptographically random refresh token and stores ONLY its SHA-256 hash.
 */
const issueAdminRefreshToken = async ({ adminId, req }) => {
  const config = getAdminTokenConfig();
  const rawToken = crypto.randomBytes(48).toString("hex");
  const tokenHash = hashRefreshToken(rawToken);
  const expiresAt = new Date(Date.now() + config.refreshTokenMs);

  await AdminRefreshTokenModel.create({
    tokenHash,
    adminId,
    expiresAt,
    isRevoked: false,
    userAgent: getRequestUserAgent(req),
    ip: getRequestIp(req),
  });

  return {
    refreshToken: rawToken,
    tokenHash,
    refreshTokenExpiresAt: expiresAt.toISOString(),
  };
};

/**
 * Revokes all active refresh tokens for an admin (used on reuse detection or deactivation).
 */
const revokeAllAdminRefreshTokens = async (adminId) => {
  if (!adminId) return 0;
  const result = await AdminRefreshTokenModel.updateMany(
    { adminId, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date() } }
  );
  return result?.modifiedCount || 0;
};

/**
 * Revokes a single refresh token idempotently (used on logout).
 */
const revokeAdminRefreshToken = async (rawToken) => {
  if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length < 20) {
    return false;
  }
  const tokenHash = hashRefreshToken(rawToken.trim());
  const result = await AdminRefreshTokenModel.updateOne(
    { tokenHash, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date() } }
  );
  return Boolean(result?.modifiedCount);
};

/**
 * Validates and rotates an Admin/Super Admin refresh token.
 * - Enforces reuse detection (revoking all sessions if a revoked token is replayed).
 * - Re-checks that the admin account is still active and approved in MongoDB.
 */
const rotateAdminRefreshToken = async ({ rawToken, req }) => {
  if (!rawToken || typeof rawToken !== "string" || rawToken.trim().length < 20) {
    return {
      ok: false,
      statusCode: 401,
      code: "ADMIN_REFRESH_TOKEN_INVALID",
      message: "Invalid refresh token. Please sign in again.",
    };
  }

  const tokenHash = hashRefreshToken(rawToken.trim());
  const stored = await AdminRefreshTokenModel.findOne({ tokenHash });

  if (!stored) {
    return {
      ok: false,
      statusCode: 401,
      code: "ADMIN_REFRESH_TOKEN_INVALID",
      message: "Refresh session not found. Please sign in again.",
    };
  }

  // Reuse detection: replay of an already-revoked token invalidates all tokens for that admin
  if (stored.isRevoked) {
    await revokeAllAdminRefreshTokens(stored.adminId);
    return {
      ok: false,
      statusCode: 401,
      code: "ADMIN_REFRESH_TOKEN_REUSED",
      message: "Session security check failed. Please sign in again.",
    };
  }

  if (new Date(stored.expiresAt).getTime() <= Date.now()) {
    stored.isRevoked = true;
    stored.revokedAt = new Date();
    await stored.save();
    return {
      ok: false,
      statusCode: 401,
      code: "ADMIN_REFRESH_TOKEN_EXPIRED",
      message: "Your refresh session has expired. Please sign in again.",
    };
  }

  const admin = await adminModel
    .findOne({
      adminId: stored.adminId,
      isActive: true,
      isRequestApproved: true,
    })
    .select("-adminKey -totpSecretEncrypted -pendingTotpSecretEncrypted -backupCodes")
    .lean();

  if (!admin) {
    await revokeAllAdminRefreshTokens(stored.adminId);
    return {
      ok: false,
      statusCode: 401,
      code: "ADMIN_ACCOUNT_INACTIVE",
      message: "Admin account is inactive or unavailable. Please sign in again.",
    };
  }

  // Rotate: issue new refresh token and revoke old one atomically
  const nextRefresh = await issueAdminRefreshToken({
    adminId: admin.adminId,
    req,
  });

  stored.isRevoked = true;
  stored.revokedAt = new Date();
  stored.replacedByTokenHash = nextRefresh.tokenHash;
  await stored.save();

  const nextAccess = generateAdminAccessToken(admin, "REFRESH");

  return {
    ok: true,
    token: nextAccess.token,
    refreshToken: nextRefresh.refreshToken,
    accessTokenExpiresIn: nextAccess.accessTokenExpiresIn,
    accessTokenExpiresInSeconds: nextAccess.accessTokenExpiresInSeconds,
    accessTokenExpiresAt: nextAccess.accessTokenExpiresAt,
    refreshTokenExpiresAt: nextRefresh.refreshTokenExpiresAt,
    admin: {
      adminId: admin.adminId,
      email: admin.email,
      name: admin.name,
      role: admin.role || "ADMIN",
      totpEnabled: Boolean(admin.totpEnabled),
      deactivationRequest: admin.deactivationRequest || { isPending: false },
    },
  };
};

module.exports = {
  parseDurationToMs,
  getAdminTokenConfig,
  hashRefreshToken,
  generateAdminAccessToken,
  issueAdminRefreshToken,
  rotateAdminRefreshToken,
  revokeAdminRefreshToken,
  revokeAllAdminRefreshTokens,
};
