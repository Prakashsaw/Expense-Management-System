const mongoose = require("mongoose");

/**
 * Per-user saved Ask ExpensePro conversation threads (Feature 2.4 enhancement).
 * Atlas M0 storage-safe: max 15 threads/user, max 30 messages/thread, 90-day TTL auto-cleanup.
 * Cascade-deleted inside accountDeletionScheduler.js when a user deletes their account.
 */
const chatMessageSchema = new mongoose.Schema(
  {
    msgId: { type: String, required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    text: { type: String, default: "", maxlength: 1000 },
    title: { type: String, default: "", maxlength: 140 },
    mode: { type: String, default: "smart_fallback", maxlength: 24 },
    cards: { type: Array, default: [] },
    chart: { type: mongoose.Schema.Types.Mixed, default: null },
    suggestions: { type: [String], default: [] },
    context: { type: mongoose.Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const aiChatSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    expenseAppUserId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: "New Conversation",
      trim: true,
      maxlength: 80,
    },
    messages: {
      type: [chatMessageSchema],
      default: [],
    },
    isPinned: {
      type: Boolean,
      default: false,
      index: true,
    },
    pinnedAt: {
      type: Date,
      default: null,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    // Unpinned threads auto-expire after 180 days (allows "Load older" past 90 days!).
    // Pinned threads set expiresAt: null so MongoDB TTL skips them permanently.
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

aiChatSessionSchema.index({ expenseAppUserId: 1, isPinned: -1, lastMessageAt: -1 });
aiChatSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AiChatSessionModel = mongoose.model("ai_chat_sessions", aiChatSessionSchema);

module.exports = AiChatSessionModel;
