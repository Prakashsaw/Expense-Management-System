const QRCode = require("qrcode");

// Standard NPCI UPI Virtual Payment Address (VPA) format: handle@bank (e.g. name@okaxis, 9876543210@ybl)
const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
const MAX_UPI_AMOUNT = 100000; // Standard NPCI single-transaction cap (INR)

const normalizeUpiId = (raw) => String(raw || "").trim().toLowerCase();

const isValidUpiId = (raw) => {
  const clean = normalizeUpiId(raw);
  return clean.length >= 5 && clean.length <= 100 && UPI_ID_REGEX.test(clean);
};

/**
 * Sanitizes text fields embedded into a UPI deep link (prevents parameter/URL injection).
 */
const sanitizeUpiText = (value, maxLen = 50) =>
  String(value || "")
    .replace(/[^\w\s.,\-()]/g, "")
    .trim()
    .slice(0, maxLen);

/**
 * Builds a standards-compliant NPCI `upi://pay?...` deep link.
 */
const buildUpiPayLink = ({ upiId, payeeName, amount, note = "ExpensePro Settlement" }) => {
  const cleanId = normalizeUpiId(upiId);
  if (!isValidUpiId(cleanId)) {
    throw new Error("Invalid UPI ID format (expected e.g. name@okaxis or 9876543210@ybl).");
  }

  const numAmount = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    throw new Error("Settlement amount must be greater than zero.");
  }

  const params = new URLSearchParams({
    pa: cleanId,
    pn: sanitizeUpiText(payeeName, 48) || "ExpensePro Member",
    am: numAmount.toFixed(2),
    cu: "INR",
    tn: sanitizeUpiText(note, 60) || "ExpensePro Settlement",
  });

  // Replace '+' with '%20' for widest compatibility across GPay, PhonePe, Paytm, and BHIM
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
};

/**
 * Generates a crisp local PNG QR data URL for a UPI payment link (zero external QR APIs!).
 */
const generateUpiQrDataUrl = async ({ upiId, payeeName, amount, note }) => {
  const upiLink = buildUpiPayLink({ upiId, payeeName, amount, note });
  const qrDataUrl = await QRCode.toDataURL(upiLink, {
    width: 280,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

  return {
    upiLink,
    qrDataUrl,
    payeeUpiId: normalizeUpiId(upiId),
    payeeName: sanitizeUpiText(payeeName, 48) || "ExpensePro Member",
    amount: Math.round(Number(amount) * 100) / 100,
    currency: "INR",
    exceedsStandardCap: Number(amount) > MAX_UPI_AMOUNT,
  };
};

module.exports = {
  UPI_ID_REGEX,
  MAX_UPI_AMOUNT,
  normalizeUpiId,
  isValidUpiId,
  sanitizeUpiText,
  buildUpiPayLink,
  generateUpiQrDataUrl,
};
