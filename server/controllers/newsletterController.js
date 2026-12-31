const crypto = require("crypto");
const validator = require("validator");
const NewsletterSubscriberModel = require("../models/newsletterSubscriberModel");
const sendMailThroughBrevo = require("../services/brevoEmailService");
const newsletterWelcomeEmail = require("../utils/emailTemplates/newsletterWelcomeEmail");
const { createUnsubscribeToken } = require("../utils/unsubscribeToken");
const CLIENT_URL = require("../utils/baseURL");

// In-memory rate limiter (5 attempts per 10 min per hashed IP)
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_HITS = 5;
const EMAIL_CONFIRM_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const ipHits = new Map();

const hashIp = (ip = "") =>
  crypto
    .createHash("sha256")
    .update(String(ip || "unknown") + (process.env.JWT_SECRETE_KEY || "ep-salt"))
    .digest("hex");

const isRateLimited = (ipHash) => {
  const now = Date.now();
  const recent = (ipHits.get(ipHash) || []).filter((ts) => now - ts < IP_WINDOW_MS);
  if (recent.length >= IP_MAX_HITS) return true;
  recent.push(now);
  ipHits.set(ipHash, recent);
  return false;
};

const buildUnsubscribeUrl = (email) => {
  const token = createUnsubscribeToken(email);
  return `${CLIENT_URL}/unsubscribe?token=${encodeURIComponent(token)}`;
};

/**
 * POST /api/v1/newsletter/subscribe (PUBLIC — zero auth required)
 * Subscribes a visitor email for ExpensePro announcements & sends a confirmation email
 * containing the exact same HMAC-signed 1-click unsubscribe link used across ExpensePro.
 * Never reveals whether an email already has a registered account (anti-enumeration).
 */
const subscribeNewsletter = async (req, res) => {
  try {
    // Silent honeypot check for automated spam bots
    if (req.body?.website && String(req.body.website).trim() !== "") {
      return res.status(200).json({
        status: "success",
        message: "You're subscribed to ExpensePro updates! Please check your inbox.",
      });
    }

    const rawEmail = String(req.body?.email || "").trim().toLowerCase();
    const source = req.body?.source === "FOOTER" ? "FOOTER" : "LANDING_PAGE";

    if (!rawEmail || rawEmail.length > 160 || !validator.isEmail(rawEmail)) {
      return res.status(400).json({
        status: "failed",
        message: "Please enter a valid email address.",
      });
    }

    const clientIpHash = hashIp(req.ip || req.headers["x-forwarded-for"] || "");
    if (isRateLimited(clientIpHash)) {
      return res.status(429).json({
        status: "failed",
        message: "Too many subscription requests. Please wait a few minutes and try again.",
      });
    }

    const existing = await NewsletterSubscriberModel.findOne({ email: rawEmail });
    const now = new Date();
    let shouldSendEmail = true;
    let isResubscribe = false;

    if (existing) {
      if (existing.status === "SUBSCRIBED") {
        // Already actively subscribed — never email-bomb an inbox
        return res.status(200).json({
          status: "success",
          alreadySubscribed: true,
          message: "You're already subscribed to ExpensePro product updates!",
        });
      }

      // Re-subscribing after a previous unsubscribe
      isResubscribe = true;
      const lastSentMs = existing.confirmationSentAt
        ? new Date(existing.confirmationSentAt).getTime()
        : 0;
      shouldSendEmail = now.getTime() - lastSentMs > EMAIL_CONFIRM_COOLDOWN_MS;

      existing.status = "SUBSCRIBED";
      existing.unsubscribedAt = null;
      existing.subscribedAt = now;
      existing.source = source;
      existing.ipHash = clientIpHash;
      existing.resubscribedCount = (existing.resubscribedCount || 0) + 1;
      if (shouldSendEmail) existing.confirmationSentAt = now;
      await existing.save();
    } else {
      await NewsletterSubscriberModel.create({
        email: rawEmail,
        status: "SUBSCRIBED",
        source,
        subscribedAt: now,
        confirmationSentAt: now,
        ipHash: clientIpHash,
      });
    }

    if (shouldSendEmail) {
      try {
        const unsubscribeUrl = buildUnsubscribeUrl(rawEmail);
        const html = newsletterWelcomeEmail({
          email: rawEmail,
          unsubscribeUrl,
          isResubscribe,
        });

        await sendMailThroughBrevo({
          to: rawEmail,
          subject: isResubscribe
            ? "Welcome Back to ExpensePro Announcements & Updates"
            : "You're Subscribed to ExpensePro Announcements & Updates",
          html,
          replyTo: process.env.EMAIL_FROM || undefined,
          headers: {
            "List-Unsubscribe": `<${unsubscribeUrl}>, <mailto:${process.env.EMAIL_FROM || "info.prakash.company@gmail.com"}?subject=unsubscribe>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });
      } catch (mailErr) {
        // Subscription is safely persisted even if transient email delivery fails
        console.error("[subscribeNewsletter] Confirmation email error:", mailErr.message);
      }
    }

    return res.status(200).json({
      status: "success",
      message: isResubscribe
        ? "Welcome back! You're re-subscribed to ExpensePro announcements."
        : "You're subscribed! Check your inbox for your confirmation email.",
    });
  } catch (error) {
    console.error("[subscribeNewsletter] Error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Could not complete your subscription right now. Please try again.",
    });
  }
};

module.exports = {
  subscribeNewsletter,
};
