const crypto = require("crypto");

const getSigningSecret = () => {
  return process.env.JWT_SECRETE_KEY || "expensepro-unsubscribe-fallback-key";
};

/**
 * Create a stateless, URL-safe HMAC-SHA256 signed unsubscribe token for an email.
 * No login required for 1-click unsubscribe.
 */
const createUnsubscribeToken = (email) => {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) throw new Error("Email is required to create unsubscribe token");

  const payloadB64 = Buffer.from(
    JSON.stringify({ email: normalized, purpose: "product-updates-unsubscribe" })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");

  return `${payloadB64}.${sig}`;
};

/**
 * Verify and decode a signed unsubscribe token using constant-time comparison.
 * Returns normalized email string or null if invalid/tampered.
 */
const verifyUnsubscribeToken = (token) => {
  try {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const [payloadB64, providedSig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(payloadB64)
      .digest("base64url");

    const bufA = Buffer.from(providedSig);
    const bufB = Buffer.from(expectedSig);
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (payload?.purpose !== "product-updates-unsubscribe" || !payload?.email) {
      return null;
    }
    return String(payload.email).trim().toLowerCase();
  } catch {
    return null;
  }
};

module.exports = {
  createUnsubscribeToken,
  verifyUnsubscribeToken,
};
