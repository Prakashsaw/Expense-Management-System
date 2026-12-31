const mongoose = require("mongoose");

/**
 * Stores email addresses subscribed from the public ExpensePro landing page
 * for product updates & feature announcements (non-signed-in visitors).
 * Integrated with HMAC-signed 1-click unsubscribe & Super Admin announcements.
 */
const newsletterSubscriberSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
      index: true,
    },
    status: {
      type: String,
      enum: ["SUBSCRIBED", "UNSUBSCRIBED"],
      default: "SUBSCRIBED",
      index: true,
    },
    source: {
      type: String,
      enum: ["LANDING_PAGE", "FOOTER"],
      default: "LANDING_PAGE",
    },
    subscribedAt: {
      type: Date,
      default: Date.now,
    },
    unsubscribedAt: {
      type: Date,
      default: null,
    },
    confirmationSentAt: {
      type: Date,
      default: null,
    },
    resubscribedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    // One-way SHA-256 hash of client IP for abuse checks (never stores raw IP)
    ipHash: {
      type: String,
      default: "",
      maxlength: 64,
    },
  },
  { timestamps: true }
);

newsletterSubscriberSchema.index({ status: 1, subscribedAt: -1 });

const NewsletterSubscriberModel = mongoose.model(
  "newsletter_subscribers",
  newsletterSubscriberSchema
);

module.exports = NewsletterSubscriberModel;
