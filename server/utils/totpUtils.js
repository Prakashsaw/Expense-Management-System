const crypto = require("crypto");
const OTPAuth = require("otpauth");
const QRCode = require("qrcode");

const TOTP_ISSUER = "ExpensePro Admin";
const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
const TOTP_ALGORITHM = "SHA1";
const BACKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Excludes 0, O, 1, I
const BACKUP_CODE_COUNT = 10;

/**
 * Retrieve and validate the 32-byte AES-256-GCM encryption key.
 * Dedicated env var: TOTP_ENCRYPTION_KEY (64 hex chars = 32 bytes).
 * Never silently falls back to plaintext.
 */
const getEncryptionKey = () => {
  const raw = (process.env.TOTP_ENCRYPTION_KEY || "").trim();
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  if (raw.length > 0) {
    // Allow passphrase/base64 forms by deriving a fixed 32-byte key via SHA-256
    return crypto.createHash("sha256").update(`expensepro-totp:${raw}`).digest();
  }
  throw new Error(
    "TOTP_ENCRYPTION_KEY is not configured. Set a 64-char hex key in server/.env and Render environment variables."
  );
};

const getHmacKey = (purpose) => {
  // Domain-separated HMAC key derived from TOTP_ENCRYPTION_KEY (or JWT_SECRETE_KEY for EMAIL_OTP only)
  const baseSecret =
    (process.env.TOTP_ENCRYPTION_KEY || "").trim() ||
    (process.env.JWT_SECRETE_KEY || "").trim();
  if (!baseSecret) {
    throw new Error("Server signing secret is not configured for 2FA hashing.");
  }
  return crypto
    .createHash("sha256")
    .update(`expensepro-2fa:${purpose}:${baseSecret}`)
    .digest();
};

/**
 * Encrypt sensitive TOTP secret at rest using AES-256-GCM.
 * Format: v1:<ivHex>:<authTagHex>:<ciphertextHex>
 */
const encryptSecret = (plainSecret) => {
  if (!plainSecret || typeof plainSecret !== "string") {
    throw new Error("Cannot encrypt an empty TOTP secret.");
  }
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12); // Recommended 96-bit GCM nonce
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainSecret, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
};

/**
 * Decrypt an AES-256-GCM encrypted TOTP secret.
 */
const decryptSecret = (storedValue) => {
  if (!storedValue || typeof storedValue !== "string") {
    throw new Error("Encrypted TOTP secret is missing.");
  }
  const parts = storedValue.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted TOTP secret format.");
  }
  const [, ivHex, authTagHex, cipherHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
};

const isTotpConfigured = () => Boolean((process.env.TOTP_ENCRYPTION_KEY || "").trim());

/**
 * Generate a new Base32 TOTP secret, otpauth:// URI, and local PNG data-URL QR code.
 * Never sends secrets to any third-party QR API.
 */
const generateTotpSetup = async ({ email }) => {
  const secret = new OTPAuth.Secret({ size: 20 }); // 160-bit RFC 6238 secret
  const totp = new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    label: String(email || "admin").trim().toLowerCase(),
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret,
  });

  const otpauthUri = totp.toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#0f172a", light: "#ffffff" },
  });

  return {
    base32Secret: secret.base32,
    otpauthUri,
    qrDataUrl,
    issuer: TOTP_ISSUER,
  };
};

/**
 * Verify a 6-digit TOTP code with ±1 step drift window and optional replay protection.
 * Returns { valid: boolean, matchedStep: number | null, replayed: boolean }
 */
const verifyTotpCode = ({
  base32Secret,
  code,
  lastUsedTimeStep = null,
  window = 1,
  timestamp = Date.now(),
}) => {
  const clean = String(code || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false, matchedStep: null, replayed: false };
  }

  const totp = new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret: OTPAuth.Secret.fromBase32(base32Secret),
  });

  const delta = totp.validate({ token: clean, window, timestamp });
  if (delta === null) {
    return { valid: false, matchedStep: null, replayed: false };
  }

  const currentStep = Math.floor(timestamp / 1000 / TOTP_PERIOD);
  const matchedStep = currentStep + delta;

  if (
    lastUsedTimeStep !== null &&
    lastUsedTimeStep !== undefined &&
    matchedStep <= Number(lastUsedTimeStep)
  ) {
    return { valid: false, matchedStep, replayed: true };
  }

  return { valid: true, matchedStep, replayed: false };
};

/**
 * Normalize a backup recovery code (strip spaces/hyphens, uppercase).
 */
const normalizeBackupCode = (code) =>
  String(code || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();

const hashBackupCode = (plainCode) => {
  const normalized = normalizeBackupCode(plainCode);
  return crypto
    .createHmac("sha256", getHmacKey("backup-code"))
    .update(normalized)
    .digest("hex");
};

/**
 * Generate N single-use readable backup recovery codes (XXXX-XXXX).
 * Returns plaintext codes (show ONCE!) and hashed records for MongoDB storage.
 */
const generateBackupCodes = (count = BACKUP_CODE_COUNT) => {
  const plainSet = new Set();
  while (plainSet.size < count) {
    let raw = "";
    for (let i = 0; i < 8; i++) {
      raw += BACKUP_CODE_ALPHABET[crypto.randomInt(0, BACKUP_CODE_ALPHABET.length)];
    }
    plainSet.add(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }

  const plainCodes = Array.from(plainSet);
  const hashedCodes = plainCodes.map((code) => ({
    codeHash: hashBackupCode(code),
    used: false,
    usedAt: null,
  }));

  return { plainCodes, hashedCodes };
};

/**
 * Verify a backup recovery code against stored hashed codes using constant-time compare.
 * Returns { valid: boolean, index: number }
 */
const verifyBackupCode = (inputCode, storedBackupCodes = []) => {
  const normalized = normalizeBackupCode(inputCode);
  if (normalized.length !== 8) return { valid: false, index: -1 };

  const candidateHash = Buffer.from(hashBackupCode(normalized), "hex");
  for (let i = 0; i < storedBackupCodes.length; i++) {
    const entry = storedBackupCodes[i];
    if (!entry || entry.used || !entry.codeHash) continue;
    const storedBuf = Buffer.from(entry.codeHash, "hex");
    if (
      storedBuf.length === candidateHash.length &&
      crypto.timingSafeEqual(storedBuf, candidateHash)
    ) {
      return { valid: true, index: i };
    }
  }
  return { valid: false, index: -1 };
};

/**
 * CSPRNG 6-digit Email OTP + domain-separated HMAC hashing & constant-time verify.
 */
const generateEmailOtp = () => String(crypto.randomInt(100000, 1000000));

const hashEmailOtp = (otp, challengeId) => {
  const clean = String(otp || "").replace(/\s+/g, "");
  return crypto
    .createHmac("sha256", getHmacKey("email-otp"))
    .update(`${challengeId}:${clean}`)
    .digest("hex");
};

const verifyEmailOtp = (otp, challengeId, storedHash) => {
  const clean = String(otp || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean) || !storedHash) return false;
  const candidateBuf = Buffer.from(hashEmailOtp(clean, challengeId), "hex");
  const storedBuf = Buffer.from(storedHash, "hex");
  return (
    storedBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(storedBuf, candidateBuf)
  );
};

/**
 * Mask an email address for safe UI display (e.g., pr*****@gmail.com).
 */
const maskEmail = (email) => {
  const str = String(email || "").trim().toLowerCase();
  const [local, domain] = str.split("@");
  if (!local || !domain) return str;
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  const stars = "*".repeat(Math.min(Math.max(local.length - visible.length, 3), 6));
  return `${visible}${stars}@${domain}`;
};

module.exports = {
  TOTP_ISSUER,
  TOTP_PERIOD,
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
};
