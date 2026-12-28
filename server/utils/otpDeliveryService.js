const axios = require("axios");
const crypto = require("crypto");

const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_VERIFY_ATTEMPTS = 5;

const getOtpExpiryMinutes = () => {
  const raw = Number(process.env.PHONE_OTP_EXPIRY_MINUTES);
  if (!Number.isFinite(raw) || raw < 1) return 10;
  return Math.min(Math.floor(raw), 60);
};

const isWhatsAppConfigured = () => {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID &&
      process.env.WHATSAPP_OTP_TEMPLATE_NAME
  );
};

const isSmsConfigured = () => {
  return Boolean(process.env.FAST2SMS_API_KEY);
};

/**
 * Returns public, secret-free configuration describing which phone OTP channels are active.
 */
const getPhoneOtpConfig = () => {
  const rawProvider = String(process.env.PHONE_OTP_PROVIDER || "")
    .trim()
    .toLowerCase();

  const whatsappReady = isWhatsAppConfigured();
  const smsReady = isSmsConfigured();

  let provider = rawProvider;
  if (!["whatsapp", "sms", "both"].includes(provider)) {
    if (whatsappReady && smsReady) provider = "both";
    else if (whatsappReady) provider = "whatsapp";
    else provider = "sms";
  }

  const enabledChannels = [];
  if ((provider === "whatsapp" || provider === "both") && whatsappReady) {
    enabledChannels.push("whatsapp");
  }
  if ((provider === "sms" || provider === "both") && smsReady) {
    enabledChannels.push("sms");
  }

  // Fallback gracefully if provider flag points to an unconfigured channel while the other IS ready
  if (enabledChannels.length === 0) {
    if (provider === "both" || provider === "whatsapp") {
      if (smsReady) enabledChannels.push("sms");
    } else if (provider === "sms") {
      if (whatsappReady) enabledChannels.push("whatsapp");
    }
  }

  const defaultChannel = enabledChannels.includes("whatsapp")
    ? "whatsapp"
    : enabledChannels[0] || "sms";

  const fallbackToSms =
    String(process.env.PHONE_OTP_FALLBACK_TO_SMS || "false").toLowerCase() === "true" &&
    smsReady;

  return {
    provider,
    enabledChannels,
    defaultChannel,
    fallbackToSms,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    expiryMinutes: getOtpExpiryMinutes(),
    maxAttempts: OTP_MAX_VERIFY_ATTEMPTS,
    whatsappConfigured: whatsappReady,
    smsConfigured: smsReady,
  };
};

/**
 * Generates a CSPRNG 6-digit OTP string.
 */
const generatePhoneOtp = () => {
  return String(crypto.randomInt(100000, 1000000));
};

const getOtpHashSecret = () => {
  return (
    process.env.PHONE_OTP_HASH_SECRET ||
    process.env.JWT_SECRETE_KEY ||
    process.env.JWT_SECRET ||
    "expensepro-phone-otp-hmac-key"
  );
};

/**
 * Hashes an OTP scoped to a specific phone identity (prevents cross-phone replay).
 */
const hashPhoneOtp = (otp, scopeKey) => {
  return crypto
    .createHmac("sha256", getOtpHashSecret())
    .update(`${String(scopeKey)}:${String(otp).trim()}`)
    .digest("hex");
};

const timingSafeEqualString = (a, b) => {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * Verifies a submitted 6-digit OTP against a stored HMAC hash (or legacy plaintext 6-digit OTP).
 */
const verifyHashedPhoneOtp = (storedValue, submittedOtp, scopeKey) => {
  if (!storedValue || storedValue === "null" || !submittedOtp) return false;
  const cleanSubmitted = String(submittedOtp).trim();
  if (!/^\d{6}$/.test(cleanSubmitted)) return false;

  // Backwards compatibility for any in-flight legacy plaintext OTP created before rollout
  if (/^\d{6}$/.test(String(storedValue))) {
    return timingSafeEqualString(String(storedValue), cleanSubmitted);
  }

  const expectedHash = hashPhoneOtp(cleanSubmitted, scopeKey);
  return timingSafeEqualString(String(storedValue), expectedHash);
};

/**
 * Maps Meta WhatsApp Cloud API error codes to clear, user/admin-friendly messages.
 */
const mapMetaWhatsAppError = (error) => {
  const metaError = error.response?.data?.error;
  const code = metaError?.code;
  const rawMessage = metaError?.message || error.message || "WhatsApp provider error.";

  switch (code) {
    case 131030:
      return "This phone number is not in your Meta WhatsApp test recipient list yet.";
    case 190:
      return "WhatsApp access token is invalid or expired. Please check WHATSAPP_ACCESS_TOKEN.";
    case 132001:
      return "WhatsApp OTP template is not approved yet or the template name/language does not match Meta.";
    case 132000:
      return "WhatsApp OTP template parameter mismatch. Please check the template configuration.";
    case 131026:
      return "This mobile number could not receive a WhatsApp message (it may not be registered on WhatsApp).";
    case 131042:
      return "WhatsApp billing/payment method is not active yet. Please verify payment settings in Meta Business Suite.";
    case 130429:
    case 131056:
    case 80007:
      return "WhatsApp rate limit reached. Please wait a moment and try again.";
    case 131047:
      return "WhatsApp message could not be delivered right now. Please try again shortly.";
    default:
      return rawMessage;
  }
};

/**
 * Resolves which delivery channel to use for a request.
 */
const resolveChannel = (requestedChannel, isIndian) => {
  const config = getPhoneOtpConfig();

  if (config.enabledChannels.length === 0) {
    return {
      ok: false,
      statusCode: 500,
      message:
        "Phone OTP service is not configured on the server. Please configure WhatsApp Cloud API or Fast2SMS.",
    };
  }

  const normalizedReq = String(requestedChannel || "")
    .trim()
    .toLowerCase();

  let chosen = normalizedReq;
  if (!chosen) {
    chosen = !isIndian && config.enabledChannels.includes("whatsapp")
      ? "whatsapp"
      : config.defaultChannel;
  }

  if (chosen !== "whatsapp" && chosen !== "sms") {
    return {
      ok: false,
      statusCode: 400,
      message: "Invalid OTP delivery channel. Please choose 'whatsapp' or 'sms'.",
    };
  }

  if (!config.enabledChannels.includes(chosen)) {
    const label = chosen === "whatsapp" ? "WhatsApp" : "SMS";
    return {
      ok: false,
      statusCode: 400,
      message: `${label} OTP is currently unavailable. Enabled channel(s): ${config.enabledChannels.join(", ")}.`,
    };
  }

  if (chosen === "sms" && !isIndian) {
    return {
      ok: false,
      statusCode: 400,
      message: config.enabledChannels.includes("whatsapp")
        ? "Fast2SMS supports India (+91) numbers only. Please select WhatsApp for international numbers."
        : "Fast2SMS currently supports India (+91) numbers only.",
    };
  }

  return { ok: true, channel: chosen, config };
};

/**
 * Sends a 6-digit OTP using Meta WhatsApp Cloud API Authentication Template (Copy Code button).
 */
const sendWhatsAppOtp = async ({ fullNumber, otp }) => {
  const version = (process.env.WHATSAPP_GRAPH_API_VERSION || "v25.0").trim();
  const phoneNumberId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  const accessToken = String(process.env.WHATSAPP_ACCESS_TOKEN || "").trim();
  const templateName = String(process.env.WHATSAPP_OTP_TEMPLATE_NAME || "").trim();
  const templateLang = String(process.env.WHATSAPP_OTP_TEMPLATE_LANG || "en").trim();

  // Meta expects digits only with country code (no leading "+")
  const recipientDigits = String(fullNumber || "").replace(/\D/g, "");

  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipientDigits,
    type: "template",
    template: {
      name: templateName,
      language: {
        code: templateLang,
      },
      components: [
        {
          type: "body",
          parameters: [
            {
              type: "text",
              text: String(otp),
            },
          ],
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [
            {
              type: "text",
              text: String(otp),
            },
          ],
        },
      ],
    },
  };

  const response = await axios.post(url, payload, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    timeout: 12000,
  });

  return {
    provider: "whatsapp",
    channel: "whatsapp",
    providerMessageId: response.data?.messages?.[0]?.id || null,
  };
};

/**
 * Sends a 6-digit OTP using the preserved Fast2SMS Quick SMS route (India +91).
 */
const sendFast2SmsOtp = async ({ cleanPhone, otp, contextLabel = "" }) => {
  if (!process.env.FAST2SMS_API_KEY) {
    const err = new Error(
      "SMS service is not configured on the server (missing FAST2SMS_API_KEY)."
    );
    err.statusCode = 500;
    throw err;
  }

  const suffix = contextLabel ? ` (${contextLabel})` : "";
  const messageData = {
    route: "q",
    message: `Your OTP for phone number verification is ${otp} - Expense Management System${suffix}.`,
    numbers: cleanPhone,
  };

  const response = await axios.post(
    "https://www.fast2sms.com/dev/bulkV2",
    messageData,
    {
      headers: {
        Authorization: process.env.FAST2SMS_API_KEY,
        "Content-Type": "application/json",
      },
      timeout: 10000,
    }
  );

  if (response.data?.return === false) {
    const providerMsg = Array.isArray(response.data?.message)
      ? response.data.message.join(" ")
      : response.data?.message || "SMS provider rejected the request.";
    const err = new Error(providerMsg);
    err.statusCode = 400;
    err.providerData = response.data;
    throw err;
  }

  return {
    provider: "fast2sms",
    channel: "sms",
    providerMessageId: response.data?.request_id || null,
  };
};

/**
 * Unified dual-provider dispatcher with optional SMS fallback for Indian (+91) numbers.
 */
const sendPhoneOtp = async ({
  parsedPhone,
  otp,
  requestedChannel,
  contextLabel = "",
}) => {
  const resolution = resolveChannel(requestedChannel, parsedPhone.isIndian);
  if (!resolution.ok) {
    const err = new Error(resolution.message);
    err.statusCode = resolution.statusCode;
    throw err;
  }

  const { channel, config } = resolution;

  if (channel === "whatsapp") {
    try {
      const result = await sendWhatsAppOtp({
        fullNumber: parsedPhone.fullNumber,
        otp,
      });
      return {
        ...result,
        fallbackUsed: false,
        cooldownSeconds: config.cooldownSeconds,
        expiryMinutes: config.expiryMinutes,
      };
    } catch (waError) {
      const mappedMsg = mapMetaWhatsAppError(waError);
      const metaCode = waError.response?.data?.error?.code;
      console.error("WhatsApp OTP send failed:", {
        status: waError.response?.status,
        code: metaCode,
        message: mappedMsg,
      });

      if (config.fallbackToSms && parsedPhone.isIndian) {
        console.warn("Falling back from WhatsApp OTP to Fast2SMS for +91 number.");
        const smsResult = await sendFast2SmsOtp({
          cleanPhone: parsedPhone.nationalNumber,
          otp,
          contextLabel,
        });
        return {
          ...smsResult,
          fallbackUsed: true,
          cooldownSeconds: config.cooldownSeconds,
          expiryMinutes: config.expiryMinutes,
        };
      }

      const err = new Error(mappedMsg);
      err.statusCode = waError.response?.status === 401 ? 502 : 400;
      err.metaCode = metaCode;
      throw err;
    }
  }

  // channel === "sms" (Fast2SMS)
  const smsResult = await sendFast2SmsOtp({
    cleanPhone: parsedPhone.nationalNumber,
    otp,
    contextLabel,
  });
  return {
    ...smsResult,
    fallbackUsed: false,
    cooldownSeconds: config.cooldownSeconds,
    expiryMinutes: config.expiryMinutes,
  };
};

module.exports = {
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_MAX_VERIFY_ATTEMPTS,
  getOtpExpiryMinutes,
  getPhoneOtpConfig,
  generatePhoneOtp,
  hashPhoneOtp,
  verifyHashedPhoneOtp,
  resolveChannel,
  sendWhatsAppOtp,
  sendFast2SmsOtp,
  sendPhoneOtp,
  mapMetaWhatsAppError,
};
