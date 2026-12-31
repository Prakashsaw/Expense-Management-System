const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { customAlphabet } = require("nanoid");
const adminModel = require("../models/adminModel");
const AdminLoginOtpModel = require("../models/adminLoginOtpModel");
const sendMailThroughBrevo = require("../services/brevoEmailService");
const adminLoginOtpEmail = require("../utils/emailTemplates/adminLoginOtpEmail");
const adminSecurityAlertEmail = require("../utils/emailTemplates/adminSecurityAlertEmail");
const { logAdminAction } = require("../services/auditLogService");
const {
  BACKUP_CODE_COUNT,
  isTotpConfigured,
  encryptSecret,
  decryptSecret,
  generateTotpSetup,
  verifyTotpCode,
  generateBackupCodes,
  verifyBackupCode,
  generateEmailOtp,
  hashEmailOtp,
  verifyEmailOtp,
  maskEmail,
} = require("../utils/totpUtils");
const {
  generateAdminAccessToken,
  issueAdminRefreshToken,
  rotateAdminRefreshToken,
  revokeAdminRefreshToken,
  revokeAllAdminRefreshTokens,
} = require("../utils/adminTokenUtils");

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CHALLENGE_TTL_SECONDS = 300;
const MAX_OTP_ATTEMPTS = 5;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const RESEND_COOLDOWN_SEC = 60;
const MAX_RESENDS = 3;
const challengeAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const getClientIp = (req) => {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) return fwd.split(",")[0].trim();
  return req.ip || req.socket?.remoteAddress || "Unknown";
};

const formatIST = (date = new Date()) => {
  try {
    return (
      new Date(date).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }) + " IST"
    );
  } catch {
    return new Date(date).toISOString();
  }
};

const timingSafeStringEqual = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const signChallengeToken = ({ challengeId, adminId, method }) =>
  jwt.sign(
    { challengeId, adminId, method, purpose: "ADMIN_2FA" },
    process.env.JWT_SECRETE_KEY,
    { expiresIn: "5m" }
  );

const verifyChallengeToken = (token) => {
  try {
    if (!token || typeof token !== "string") return null;
    const decoded = jwt.verify(token, process.env.JWT_SECRETE_KEY);
    if (
      !decoded ||
      decoded.purpose !== "ADMIN_2FA" ||
      !decoded.challengeId ||
      !decoded.adminId
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
};

const sendSecurityAlertSafe = async ({ to, name, eventType, ipAddress, extraNote = "" }) => {
  try {
    if (!to) return;
    const { subject, html } = adminSecurityAlertEmail({
      name,
      eventType,
      timestampIST: formatIST(),
      ipAddress: ipAddress || "Unknown",
      extraNote,
    });
    await sendMailThroughBrevo({ to, subject, html });
  } catch (err) {
    console.error(`Failed to send security alert (${eventType}) to ${to}:`, err.message);
  }
};

const getRemainingBackupCount = (admin) =>
  Array.isArray(admin?.backupCodes)
    ? admin.backupCodes.filter((c) => c && !c.used).length
    : 0;

/**
 * Track failed login/2FA attempts and apply 15-minute lockout on 5th consecutive failure.
 */
const recordFailedAttemptAndMaybeLock = async (admin, ipAddress = "Unknown") => {
  const nextCount = (Number(admin.failedLoginAttempts) || 0) + 1;
  if (nextCount >= MAX_FAILED_LOGIN_ATTEMPTS) {
    admin.failedLoginAttempts = 0;
    admin.lockUntil = new Date(Date.now() + LOCKOUT_MS);
    await admin.save();
    sendSecurityAlertSafe({
      to: admin.email,
      name: admin.name,
      eventType: "ACCOUNT_LOCKED",
      ipAddress,
    });
    return { locked: true, lockMinutes: Math.ceil(LOCKOUT_MS / 60000) };
  }
  admin.failedLoginAttempts = nextCount;
  await admin.save();
  return { locked: false, remaining: MAX_FAILED_LOGIN_ATTEMPTS - nextCount };
};

/**
 * Create a Step 2 2FA challenge after Step 1 (email + adminKey) passes.
 * TOTP-enrolled accounts strictly require TOTP / backup code (NO Email OTP downgrade).
 */
const createLoginChallenge = async ({ admin, req }) => {
  const ipAddress = getClientIp(req);
  const userAgent = String(req.headers["user-agent"] || "Unknown").slice(0, 200);
  const nanoid = customAlphabet(challengeAlphabet, 20);
  const challengeId = `2fa_${nanoid()}`;
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

  // Invalidate any previous unused challenges for this admin
  await AdminLoginOtpModel.deleteMany({ adminId: admin.adminId });

  const useTotp = Boolean(admin.totpEnabled && admin.totpSecretEncrypted);

  if (useTotp) {
    await AdminLoginOtpModel.create({
      challengeId,
      adminId: admin.adminId,
      email: admin.email,
      method: "TOTP",
      otpHash: null,
      attempts: 0,
      resendCount: 0,
      lastSentAt: null,
      ipAddress,
      userAgent,
      expiresAt,
    });

    const challengeToken = signChallengeToken({
      challengeId,
      adminId: admin.adminId,
      method: "TOTP",
    });

    return {
      status: "otp_required",
      method: "TOTP",
      challengeToken,
      maskedEmail: maskEmail(admin.email),
      expiresInSeconds: CHALLENGE_TTL_SECONDS,
      backupCodesRemaining: getRemainingBackupCount(admin),
      message: "Enter the 6-digit code from your Authenticator App.",
    };
  }

  // Not yet enrolled in TOTP -> hardened Email OTP
  const otp = generateEmailOtp();
  const otpHash = hashEmailOtp(otp, challengeId);

  const challenge = await AdminLoginOtpModel.create({
    challengeId,
    adminId: admin.adminId,
    email: admin.email,
    method: "EMAIL_OTP",
    otpHash,
    attempts: 0,
    resendCount: 0,
    lastSentAt: new Date(),
    ipAddress,
    userAgent,
    expiresAt,
  });

  try {
    const html = adminLoginOtpEmail({
      name: admin.name,
      otp,
      expiresMinutes: 5,
      ipAddress,
      userAgent,
      timestampIST: formatIST(),
    });
    await sendMailThroughBrevo({
      to: admin.email,
      subject: `${otp} is your ExpensePro Admin verification code`,
      html,
    });
  } catch (mailErr) {
    // Fail-closed: delete challenge if email delivery fails
    await AdminLoginOtpModel.deleteOne({ _id: challenge._id });
    throw new Error(`Failed to send verification code email: ${mailErr.message}`);
  }

  const challengeToken = signChallengeToken({
    challengeId,
    adminId: admin.adminId,
    method: "EMAIL_OTP",
  });

  return {
    status: "otp_required",
    method: "EMAIL_OTP",
    challengeToken,
    maskedEmail: maskEmail(admin.email),
    expiresInSeconds: CHALLENGE_TTL_SECONDS,
    cooldownSeconds: RESEND_COOLDOWN_SEC,
    maxResends: MAX_RESENDS,
    message: `A 6-digit verification code has been sent to ${maskEmail(admin.email)}.`,
  };
};

// POST /api/v1/admin/login/verify-2fa (PUBLIC — requires Step 1 challengeToken)
const verifyAdmin2FA = async (req, res) => {
  try {
    const { challengeToken, code, codeType } = req.body || {};
    const decoded = verifyChallengeToken(challengeToken);
    if (!decoded) {
      return res.status(401).json({
        status: "failed",
        code: "CHALLENGE_INVALID",
        message: "Verification session expired or invalid. Please sign in again.",
      });
    }

    const challenge = await AdminLoginOtpModel.findOne({
      challengeId: decoded.challengeId,
      adminId: decoded.adminId,
    });

    if (!challenge || new Date(challenge.expiresAt).getTime() <= Date.now()) {
      if (challenge) await AdminLoginOtpModel.deleteOne({ _id: challenge._id });
      return res.status(401).json({
        status: "failed",
        code: "CHALLENGE_EXPIRED",
        message: "Verification code expired. Please sign in again.",
      });
    }

    const admin = await adminModel.findOne({
      adminId: decoded.adminId,
      isActive: true,
      isRequestApproved: true,
    });

    if (!admin) {
      await AdminLoginOtpModel.deleteOne({ _id: challenge._id });
      return res.status(401).json({
        status: "failed",
        message: "Admin account is no longer active or approved.",
      });
    }

    if (admin.lockUntil && new Date(admin.lockUntil).getTime() > Date.now()) {
      const minsLeft = Math.ceil((new Date(admin.lockUntil).getTime() - Date.now()) / 60000);
      await AdminLoginOtpModel.deleteOne({ _id: challenge._id });
      return res.status(429).json({
        status: "failed",
        message: `Account temporarily locked due to too many failed attempts. Try again in ${minsLeft} minute${minsLeft === 1 ? "" : "s"}.`,
      });
    }

    const requestedType = String(codeType || challenge.method).toUpperCase();
    const ipAddress = getClientIp(req);

    // STRICT NO-DOWNGRADE GUARD: TOTP-enabled accounts cannot verify via EMAIL_OTP
    if (challenge.method === "TOTP" && requestedType === "EMAIL_OTP") {
      return res.status(403).json({
        status: "failed",
        message: "Email OTP is disabled for accounts protected by an Authenticator App. Use your TOTP code or a backup recovery code.",
      });
    }

    if (challenge.method === "EMAIL_OTP" && requestedType !== "EMAIL_OTP") {
      return res.status(400).json({
        status: "failed",
        message: "Please enter the 6-digit code sent to your email.",
      });
    }

    let verified = false;
    let usedBackupCode = false;
    let remainingBackupCodes = null;

    if (requestedType === "TOTP") {
      if (!admin.totpSecretEncrypted) {
        return res.status(400).json({
          status: "failed",
          message: "Authenticator App is not configured for this account.",
        });
      }
      const plainSecret = decryptSecret(admin.totpSecretEncrypted);
      const check = verifyTotpCode({
        base32Secret: plainSecret,
        code,
        lastUsedTimeStep: admin.lastUsedTotpStep,
        window: 1,
      });

      if (check.replayed) {
        return res.status(400).json({
          status: "failed",
          code: "TOTP_REPLAYED",
          message: "This code was already used. Please wait for the next 30-second code.",
        });
      }

      if (check.valid) {
        verified = true;
        admin.lastUsedTotpStep = check.matchedStep;
      }
    } else if (requestedType === "BACKUP_CODE") {
      const check = verifyBackupCode(code, admin.backupCodes);
      if (check.valid) {
        verified = true;
        usedBackupCode = true;
        admin.backupCodes[check.index].used = true;
        admin.backupCodes[check.index].usedAt = new Date();
        remainingBackupCodes = getRemainingBackupCount(admin);
      }
    } else if (requestedType === "EMAIL_OTP") {
      verified = verifyEmailOtp(code, challenge.challengeId, challenge.otpHash);
    } else {
      return res.status(400).json({
        status: "failed",
        message: "Unsupported verification method.",
      });
    }

    if (!verified) {
      const nextAttempts = (challenge.attempts || 0) + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await AdminLoginOtpModel.deleteOne({ _id: challenge._id });
        const lockResult = await recordFailedAttemptAndMaybeLock(admin, ipAddress);
        return res.status(429).json({
          status: "failed",
          code: "CHALLENGE_LOCKED",
          message: lockResult.locked
            ? `Too many invalid codes. Your account is temporarily locked for ${lockResult.lockMinutes} minutes.`
            : "Too many invalid codes. Please restart sign-in from Step 1.",
        });
      }

      challenge.attempts = nextAttempts;
      await challenge.save();
      const left = MAX_OTP_ATTEMPTS - nextAttempts;
      return res.status(400).json({
        status: "failed",
        attemptsRemaining: left,
        message: `Invalid ${requestedType === "BACKUP_CODE" ? "backup recovery code" : "verification code"}. ${left} attempt${left === 1 ? "" : "s"} remaining.`,
      });
    }

    // Success! Single-use delete all pending challenges & issue real Admin JWT
    await AdminLoginOtpModel.deleteMany({ adminId: admin.adminId });

    const superEmails = (process.env.SUPER_ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (superEmails.includes(admin.email.toLowerCase()) && admin.role !== "SUPER_ADMIN") {
      admin.role = "SUPER_ADMIN";
    }

    admin.failedLoginAttempts = 0;
    admin.lockUntil = null;
    admin.lastLogin = new Date();
    await admin.save();

    if (usedBackupCode) {
      sendSecurityAlertSafe({
        to: admin.email,
        name: admin.name,
        eventType: "BACKUP_CODE_USED",
        ipAddress,
        extraNote: `${remainingBackupCodes} unused backup recovery code${remainingBackupCodes === 1 ? "" : "s"} remaining. Consider regenerating a fresh set if running low.`,
      });
    }

    const adminRole = admin.role || "ADMIN";
    const {
      token,
      accessTokenExpiresIn,
      accessTokenExpiresInSeconds,
      accessTokenExpiresAt,
    } = generateAdminAccessToken(admin, requestedType);
    const { refreshToken, refreshTokenExpiresAt } = await issueAdminRefreshToken({
      adminId: admin.adminId,
      req,
    });

    await logAdminAction({
      req,
      actor: {
        adminId: admin.adminId,
        name: admin.name,
        email: admin.email,
        role: adminRole,
      },
      action: "ADMIN_LOGIN_SUCCESS",
      targetType: "admin",
      targetId: admin.adminId,
      targetLabel: admin.email,
      metadata: { usedBackupCode, method: usedBackupCode ? "BACKUP_CODE" : "2FA" },
    });

    return res.status(200).json({
      status: "success",
      message: usedBackupCode
        ? `Signed in with backup code (${remainingBackupCodes} remaining).`
        : "Admin login successful!",
      token,
      refreshToken,
      accessTokenExpiresIn,
      accessTokenExpiresInSeconds,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
      usedBackupCode,
      backupCodesRemaining: getRemainingBackupCount(admin),
      admin: {
        adminId: admin.adminId,
        email: admin.email,
        name: admin.name,
        role: adminRole,
        totpEnabled: Boolean(admin.totpEnabled),
        backupCodesRemaining: getRemainingBackupCount(admin),
        deactivationRequest: admin.deactivationRequest || { isPending: false },
        token,
        refreshToken,
        accessTokenExpiresIn,
        accessTokenExpiresAt,
      },
    });
  } catch (error) {
    console.error("verifyAdmin2FA error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to verify two-factor authentication code.",
    });
  }
};

// POST /api/v1/admin/login/resend-otp (PUBLIC — strictly for EMAIL_OTP challenges)
const resendAdminLoginOtp = async (req, res) => {
  try {
    const { challengeToken } = req.body || {};
    const decoded = verifyChallengeToken(challengeToken);
    if (!decoded) {
      return res.status(401).json({
        status: "failed",
        code: "CHALLENGE_INVALID",
        message: "Verification session expired. Please sign in again.",
      });
    }

    const challenge = await AdminLoginOtpModel.findOne({
      challengeId: decoded.challengeId,
      adminId: decoded.adminId,
    });

    if (!challenge || new Date(challenge.expiresAt).getTime() <= Date.now()) {
      return res.status(401).json({
        status: "failed",
        code: "CHALLENGE_EXPIRED",
        message: "Verification session expired. Please sign in again.",
      });
    }

    if (challenge.method !== "EMAIL_OTP") {
      return res.status(400).json({
        status: "failed",
        message: "Resend is only available for Email OTP challenges.",
      });
    }

    if ((challenge.resendCount || 0) >= MAX_RESENDS) {
      return res.status(429).json({
        status: "failed",
        message: `Maximum resend limit (${MAX_RESENDS}) reached. Please restart sign-in from Step 1.`,
      });
    }

    const elapsedSec = challenge.lastSentAt
      ? Math.floor((Date.now() - new Date(challenge.lastSentAt).getTime()) / 1000)
      : RESEND_COOLDOWN_SEC;
    if (elapsedSec < RESEND_COOLDOWN_SEC) {
      const retryAfterSeconds = RESEND_COOLDOWN_SEC - elapsedSec;
      return res.status(429).json({
        status: "failed",
        retryAfterSeconds,
        message: `Please wait ${retryAfterSeconds}s before requesting a new code.`,
      });
    }

    const admin = await adminModel.findOne({
      adminId: decoded.adminId,
      isActive: true,
      isRequestApproved: true,
    });
    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Admin account not found or inactive.",
      });
    }

    const otp = generateEmailOtp();
    const otpHash = hashEmailOtp(otp, challenge.challengeId);
    const ipAddress = getClientIp(req);
    const userAgent = String(req.headers["user-agent"] || "Unknown").slice(0, 200);

    challenge.otpHash = otpHash;
    challenge.attempts = 0;
    challenge.resendCount = (challenge.resendCount || 0) + 1;
    challenge.lastSentAt = new Date();
    challenge.expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
    await challenge.save();

    const html = adminLoginOtpEmail({
      name: admin.name,
      otp,
      expiresMinutes: 5,
      ipAddress,
      userAgent,
      timestampIST: formatIST(),
    });
    await sendMailThroughBrevo({
      to: admin.email,
      subject: `${otp} is your new ExpensePro Admin verification code`,
      html,
    });

    const newToken = signChallengeToken({
      challengeId: challenge.challengeId,
      adminId: admin.adminId,
      method: "EMAIL_OTP",
    });

    return res.status(200).json({
      status: "success",
      challengeToken: newToken,
      cooldownSeconds: RESEND_COOLDOWN_SEC,
      expiresInSeconds: CHALLENGE_TTL_SECONDS,
      resendsRemaining: MAX_RESENDS - challenge.resendCount,
      message: `A fresh verification code has been sent to ${maskEmail(admin.email)}.`,
    });
  } catch (error) {
    console.error("resendAdminLoginOtp error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to resend verification code.",
    });
  }
};

// GET /api/v1/admin/2fa/status (AUTH)
const getTwoFactorStatus = async (req, res) => {
  try {
    const admin = await adminModel
      .findOne({ adminId: req.admin.adminId, isActive: true })
      .select("totpEnabled totpEnabledAt backupCodes role email")
      .lean();

    if (!admin) {
      return res.status(404).json({ status: "failed", message: "Admin not found." });
    }

    return res.status(200).json({
      status: "success",
      totpConfigured: isTotpConfigured(),
      totpEnabled: Boolean(admin.totpEnabled),
      totpEnabledAt: admin.totpEnabledAt || null,
      backupCodesRemaining: getRemainingBackupCount(admin),
      backupCodesTotal: BACKUP_CODE_COUNT,
      activeMethod: admin.totpEnabled ? "TOTP" : "EMAIL_OTP",
    });
  } catch (error) {
    console.error("getTwoFactorStatus error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load two-factor authentication status.",
    });
  }
};

// POST /api/v1/admin/2fa/totp/setup (AUTH — Phase 1 of two-phase enrollment)
const startTotpSetup = async (req, res) => {
  try {
    if (!isTotpConfigured()) {
      return res.status(503).json({
        status: "failed",
        message:
          "Server is missing TOTP_ENCRYPTION_KEY. Please configure a 64-char hex key in environment variables first.",
      });
    }

    const admin = await adminModel.findOne({
      adminId: req.admin.adminId,
      isActive: true,
    });
    if (!admin) {
      return res.status(404).json({ status: "failed", message: "Admin not found." });
    }

    if (admin.totpEnabled) {
      return res.status(400).json({
        status: "failed",
        message:
          "Authenticator App is already enabled. Disable it first (with your admin key and current code) before setting up a new device.",
      });
    }

    const setup = await generateTotpSetup({ email: admin.email });
    admin.pendingTotpSecretEncrypted = encryptSecret(setup.base32Secret);
    await admin.save();

    return res.status(200).json({
      status: "success",
      qrDataUrl: setup.qrDataUrl,
      manualKey: setup.base32Secret,
      issuer: setup.issuer,
      email: admin.email,
    });
  } catch (error) {
    console.error("startTotpSetup error:", error);
    return res.status(500).json({
      status: "failed",
      message: error.message || "Failed to initialize Authenticator App setup.",
    });
  }
};

// POST /api/v1/admin/2fa/totp/verify-setup (AUTH — Phase 2: activates TOTP + issues 10 backup codes)
const verifyTotpSetup = async (req, res) => {
  try {
    const { code } = req.body || {};
    const admin = await adminModel.findOne({
      adminId: req.admin.adminId,
      isActive: true,
    });
    if (!admin) {
      return res.status(404).json({ status: "failed", message: "Admin not found." });
    }

    if (!admin.pendingTotpSecretEncrypted) {
      return res.status(400).json({
        status: "failed",
        message: "No pending Authenticator App setup found. Please start setup again.",
      });
    }

    const plainSecret = decryptSecret(admin.pendingTotpSecretEncrypted);
    const check = verifyTotpCode({ base32Secret: plainSecret, code, window: 1 });
    if (!check.valid) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid 6-digit code. Make sure your device clock is set to automatic and try again.",
      });
    }

    const { plainCodes, hashedCodes } = generateBackupCodes(BACKUP_CODE_COUNT);

    admin.totpSecretEncrypted = admin.pendingTotpSecretEncrypted;
    admin.pendingTotpSecretEncrypted = null;
    admin.totpEnabled = true;
    admin.totpEnabledAt = new Date();
    admin.lastUsedTotpStep = check.matchedStep;
    admin.backupCodes = hashedCodes;
    await admin.save();

    await AdminLoginOtpModel.deleteMany({ adminId: admin.adminId });

    sendSecurityAlertSafe({
      to: admin.email,
      name: admin.name,
      eventType: "TOTP_ENABLED",
      ipAddress: getClientIp(req),
      extraNote: `${BACKUP_CODE_COUNT} single-use backup recovery codes were generated.`,
    });

    return res.status(200).json({
      status: "success",
      message: "Authenticator App (TOTP) enabled! Save your 10 backup recovery codes now.",
      backupCodes: plainCodes,
      totpEnabled: true,
      backupCodesRemaining: BACKUP_CODE_COUNT,
    });
  } catch (error) {
    console.error("verifyTotpSetup error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to verify Authenticator App setup.",
    });
  }
};

/**
 * Shared re-authentication check for sensitive 2FA mutations (adminKey + live TOTP or backup code).
 */
const reauthenticateForTwoFactorChange = (admin, { adminKey, code }) => {
  if (!adminKey || !timingSafeStringEqual(String(adminKey).trim(), admin.adminKey || "")) {
    return { ok: false, message: "Invalid 16-character security admin key." };
  }
  if (!admin.totpEnabled || !admin.totpSecretEncrypted) {
    return { ok: false, message: "Authenticator App is not enabled on this account." };
  }
  const plainSecret = decryptSecret(admin.totpSecretEncrypted);
  const totpCheck = verifyTotpCode({
    base32Secret: plainSecret,
    code,
    lastUsedTimeStep: admin.lastUsedTotpStep,
    window: 1,
  });
  if (totpCheck.valid) {
    return { ok: true, usedTotpStep: totpCheck.matchedStep, usedBackupIndex: -1 };
  }
  const backupCheck = verifyBackupCode(code, admin.backupCodes);
  if (backupCheck.valid) {
    return { ok: true, usedTotpStep: null, usedBackupIndex: backupCheck.index };
  }
  return {
    ok: false,
    message: totpCheck.replayed
      ? "That code was already used. Please wait for the next 30-second code."
      : "Invalid 6-digit authenticator code or backup recovery code.",
  };
};

// POST /api/v1/admin/2fa/backup-codes/regenerate (AUTH — requires re-auth)
const regenerateBackupCodes = async (req, res) => {
  try {
    const { adminKey, code } = req.body || {};
    const admin = await adminModel.findOne({ adminId: req.admin.adminId, isActive: true });
    if (!admin) {
      return res.status(404).json({ status: "failed", message: "Admin not found." });
    }

    const authCheck = reauthenticateForTwoFactorChange(admin, { adminKey, code });
    if (!authCheck.ok) {
      return res.status(400).json({ status: "failed", message: authCheck.message });
    }

    const { plainCodes, hashedCodes } = generateBackupCodes(BACKUP_CODE_COUNT);
    if (authCheck.usedTotpStep !== null) {
      admin.lastUsedTotpStep = authCheck.usedTotpStep;
    }
    admin.backupCodes = hashedCodes;
    await admin.save();

    sendSecurityAlertSafe({
      to: admin.email,
      name: admin.name,
      eventType: "BACKUP_CODES_REGENERATED",
      ipAddress: getClientIp(req),
    });

    return res.status(200).json({
      status: "success",
      message: "New backup recovery codes generated. Previous codes are now invalid.",
      backupCodes: plainCodes,
      backupCodesRemaining: BACKUP_CODE_COUNT,
    });
  } catch (error) {
    console.error("regenerateBackupCodes error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to regenerate backup recovery codes.",
    });
  }
};

// POST /api/v1/admin/2fa/totp/disable (AUTH — requires re-auth)
const disableTotp = async (req, res) => {
  try {
    const { adminKey, code } = req.body || {};
    const admin = await adminModel.findOne({ adminId: req.admin.adminId, isActive: true });
    if (!admin) {
      return res.status(404).json({ status: "failed", message: "Admin not found." });
    }

    const authCheck = reauthenticateForTwoFactorChange(admin, { adminKey, code });
    if (!authCheck.ok) {
      return res.status(400).json({ status: "failed", message: authCheck.message });
    }

    admin.totpEnabled = false;
    admin.totpSecretEncrypted = null;
    admin.pendingTotpSecretEncrypted = null;
    admin.totpEnabledAt = null;
    admin.lastUsedTotpStep = null;
    admin.backupCodes = [];
    await admin.save();

    sendSecurityAlertSafe({
      to: admin.email,
      name: admin.name,
      eventType: "TOTP_DISABLED",
      ipAddress: getClientIp(req),
    });

    return res.status(200).json({
      status: "success",
      message:
        "Authenticator App disabled. Future logins will require Email OTP until you re-enable TOTP.",
      totpEnabled: false,
      backupCodesRemaining: 0,
    });
  } catch (error) {
    console.error("disableTotp error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to disable Authenticator App.",
    });
  }
};

// POST /api/v1/admin/admins/:adminId/reset-2fa (SUPER_ADMIN only — lost phone recovery)
const superAdminResetTwoFactor = async (req, res) => {
  try {
    const { adminId } = req.params;
    const reason = String(req.body?.reason || "").trim().slice(0, 300);

    if (adminId === req.admin?.adminId) {
      return res.status(400).json({
        status: "failed",
        message:
          "You cannot reset your own 2FA from here. Use Admin Profile → Disable TOTP or ask another Super Admin.",
      });
    }

    const target = await adminModel.findOne({ adminId });
    if (!target) {
      return res.status(404).json({ status: "failed", message: "Admin account not found." });
    }

    target.totpEnabled = false;
    target.totpSecretEncrypted = null;
    target.pendingTotpSecretEncrypted = null;
    target.totpEnabledAt = null;
    target.lastUsedTotpStep = null;
    target.backupCodes = [];
    target.failedLoginAttempts = 0;
    target.lockUntil = null;
    await target.save();

    await AdminLoginOtpModel.deleteMany({ adminId: target.adminId });
    await revokeAllAdminRefreshTokens(target.adminId);

    const note = reason
      ? `Reset by Super Admin ${req.admin?.name || req.admin?.email}. Note: ${reason}`
      : `Reset by Super Admin ${req.admin?.name || req.admin?.email}.`;

    await sendSecurityAlertSafe({
      to: target.email,
      name: target.name,
      eventType: "TOTP_RESET_BY_SUPER_ADMIN",
      ipAddress: getClientIp(req),
      extraNote: note,
    });

    await logAdminAction({
      req,
      action: "ADMIN_2FA_RESET",
      targetType: "admin",
      targetId: target.adminId,
      targetLabel: target.email,
      metadata: { name: target.name, reason },
    });

    return res.status(200).json({
      status: "success",
      message: `2FA reset for ${target.name}. They can sign in with Email OTP and re-enroll their Authenticator App.`,
    });
  } catch (error) {
    console.error("superAdminResetTwoFactor error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to reset two-factor authentication.",
    });
  }
};

// POST /api/v1/admin/refresh-token (PUBLIC — requires valid hashed refresh token)
const refreshAdminToken = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    const result = await rotateAdminRefreshToken({ rawToken: refreshToken, req });

    if (!result.ok) {
      return res.status(result.statusCode || 401).json({
        status: "failed",
        code: result.code,
        message: result.message,
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Admin session refreshed successfully.",
      token: result.token,
      refreshToken: result.refreshToken,
      accessTokenExpiresIn: result.accessTokenExpiresIn,
      accessTokenExpiresInSeconds: result.accessTokenExpiresInSeconds,
      accessTokenExpiresAt: result.accessTokenExpiresAt,
      refreshTokenExpiresAt: result.refreshTokenExpiresAt,
      admin: {
        ...result.admin,
        token: result.token,
        refreshToken: result.refreshToken,
        accessTokenExpiresIn: result.accessTokenExpiresIn,
        accessTokenExpiresAt: result.accessTokenExpiresAt,
      },
    });
  } catch (error) {
    console.error("refreshAdminToken error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to refresh admin session.",
    });
  }
};

// POST /api/v1/admin/logout (PUBLIC idempotent — revokes refresh token if provided)
const adminLogout = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    await revokeAdminRefreshToken(refreshToken);
    return res.status(200).json({
      status: "success",
      message: "Admin logged out successfully.",
    });
  } catch (error) {
    console.error("adminLogout error:", error);
    return res.status(200).json({
      status: "success",
      message: "Admin logged out successfully.",
    });
  }
};

module.exports = {
  CHALLENGE_TTL_MS,
  MAX_OTP_ATTEMPTS,
  MAX_FAILED_LOGIN_ATTEMPTS,
  LOCKOUT_MS,
  RESEND_COOLDOWN_SEC,
  MAX_RESENDS,
  timingSafeStringEqual,
  signChallengeToken,
  verifyChallengeToken,
  recordFailedAttemptAndMaybeLock,
  createLoginChallenge,
  verifyAdmin2FA,
  resendAdminLoginOtp,
  refreshAdminToken,
  adminLogout,
  getTwoFactorStatus,
  startTotpSetup,
  verifyTotpSetup,
  regenerateBackupCodes,
  disableTotp,
  superAdminResetTwoFactor,
};
