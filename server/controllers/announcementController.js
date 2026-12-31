const { customAlphabet } = require("nanoid");
const validator = require("validator");
const userModel = require("../models/userModel");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const NewsletterSubscriberModel = require("../models/newsletterSubscriberModel");
const AccountDeletionRequestModel = require("../models/accountDeletionRequestModel");
const ProductAnnouncementBatchModel = require("../models/productAnnouncementBatchModel");
const ProductAnnouncementLogModel = require("../models/productAnnouncementLogModel");
const adminModel = require("../models/adminModel");
const sendMailThroughBrevo = require("../services/brevoEmailService");
const productUpdateEmail = require("../utils/emailTemplates/productUpdateEmail");
const { logAdminAction } = require("../services/auditLogService");
const { getFeatureFlags } = require("../services/featureFlagService");
const {
  createUnsubscribeToken,
  verifyUnsubscribeToken,
} = require("../utils/unsubscribeToken");
const CLIENT_URL = require("../utils/baseURL");

const DAILY_LIMIT = 50;
const MAX_SELECTED_EMAILS = 50;
const COOLDOWN_DAYS = 60;
const COOLDOWN_MS = COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
const DEFAULT_SUBJECT = "Big Update in ExpensePro: PWA, Push Alerts, Multi-Currency, UPI QR & More";
const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const getTodayIST = () => {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Build absolute backend API unsubscribe header URL if available, else frontend link
const buildUnsubscribeUrls = (email) => {
  const token = createUnsubscribeToken(email);
  const encoded = encodeURIComponent(token);
  const frontendUrl = `${CLIENT_URL}/unsubscribe?token=${encoded}`;
  return { token, frontendUrl };
};

/**
 * Pure helper to deduplicate verified users across Email & Google collections
 * and classify eligibility against unsubscribed, pending deletion, and 60-day cooldown.
 */
const classifyRecipients = ({
  emailUsers,
  googleUsers,
  newsletterSubscribers = [],
  pendingDeletionUserIds,
  recentSentMap, // Map<lowercaseEmail, Date>
  now = new Date(),
}) => {
  const byEmail = new Map();
  const registeredEmails = new Set();

  // Insert EMAIL users first
  for (const u of emailUsers) {
    const email = String(u.email || "").trim().toLowerCase();
    if (!email) continue;
    registeredEmails.add(email);
    byEmail.set(email, {
      email,
      expenseAppUserId: u.expenseAppUserId || null,
      userName: u.name || "User",
      authProvider: "EMAIL",
      unsubscribed: Boolean(u.productUpdatesUnsubscribed),
      userIds: u.expenseAppUserId ? [u.expenseAppUserId] : [],
    });
  }

  // Merge GOOGLE users (deduplicate if same email exists in both collections)
  for (const g of googleUsers) {
    const email = String(g.email || "").trim().toLowerCase();
    if (!email) continue;
    registeredEmails.add(email);
    if (byEmail.has(email)) {
      const existing = byEmail.get(email);
      // Respect unsubscribe if EITHER record unsubscribed
      if (g.productUpdatesUnsubscribed) existing.unsubscribed = true;
      if (g.expenseAppUserId) existing.userIds.push(g.expenseAppUserId);
      if (!existing.userName || existing.userName === "User") {
        existing.userName = g.name || "User";
      }
    } else {
      byEmail.set(email, {
        email,
        expenseAppUserId: g.expenseAppUserId || null,
        userName: g.name || "User",
        authProvider: "GOOGLE",
        unsubscribed: Boolean(g.productUpdatesUnsubscribed),
        userIds: g.expenseAppUserId ? [g.expenseAppUserId] : [],
      });
    }
  }

  // Merge public landing-page newsletter subscribers (deduplicated against registered users)
  let guestSubscribersCount = 0;
  let convertedSubscribersCount = 0;
  let unsubscribedGuestsCount = 0;

  for (const sub of newsletterSubscribers) {
    const email = String(sub.email || "").trim().toLowerCase();
    if (!email) continue;
    const isSubUnsubscribed = sub.status === "UNSUBSCRIBED";

    if (registeredEmails.has(email)) {
      if (!isSubUnsubscribed) convertedSubscribersCount++;
      // If registered user unsubscribed from newsletter link, respect it everywhere
      if (isSubUnsubscribed && byEmail.has(email)) {
        byEmail.get(email).unsubscribed = true;
      }
      continue;
    }

    if (isSubUnsubscribed) {
      unsubscribedGuestsCount++;
      byEmail.set(email, {
        email,
        expenseAppUserId: null,
        userName: "Subscriber",
        authProvider: "SUBSCRIBER",
        unsubscribed: true,
        userIds: [],
      });
      continue;
    }

    guestSubscribersCount++;
    byEmail.set(email, {
      email,
      expenseAppUserId: null,
      userName: "Subscriber",
      authProvider: "SUBSCRIBER",
      unsubscribed: false,
      userIds: [],
    });
  }

  const eligible = [];
  let unsubscribedCount = 0;
  let pendingDeletionCount = 0;
  let onCooldownCount = 0;
  const cutoff = now.getTime() - COOLDOWN_MS;

  for (const candidate of byEmail.values()) {
    if (candidate.unsubscribed) {
      unsubscribedCount++;
      continue;
    }
    const hasPendingDeletion = candidate.userIds.some((id) =>
      pendingDeletionUserIds.has(id)
    );
    if (hasPendingDeletion) {
      pendingDeletionCount++;
      continue;
    }
    const lastSentAt = recentSentMap.get(candidate.email);
    if (lastSentAt && new Date(lastSentAt).getTime() > cutoff) {
      onCooldownCount++;
      continue;
    }
    eligible.push({
      ...candidate,
      lastSentAt: lastSentAt || null,
    });
  }

  // Prioritize never-emailed users first, then oldest-emailed users
  eligible.sort((a, b) => {
    if (!a.lastSentAt && b.lastSentAt) return -1;
    if (a.lastSentAt && !b.lastSentAt) return 1;
    if (!a.lastSentAt && !b.lastSentAt) return a.email.localeCompare(b.email);
    return new Date(a.lastSentAt) - new Date(b.lastSentAt);
  });

  return {
    totalUniqueVerified: registeredEmails.size,
    totalAudience: byEmail.size,
    guestSubscribersCount,
    convertedSubscribersCount,
    unsubscribedGuestsCount,
    eligible,
    unsubscribedCount,
    pendingDeletionCount,
    onCooldownCount,
  };
};

const loadEligibilitySnapshot = async () => {
  const now = new Date();
  const todayIST = getTodayIST();
  const cooldownCutoff = new Date(now.getTime() - COOLDOWN_MS);

  const [emailUsers, googleUsers, newsletterSubscribers, pendingDeletions, sentTodayCount, recentLogs] =
    await Promise.all([
      userModel
        .find({ isVerified: true })
        .select("expenseAppUserId name email productUpdatesUnsubscribed")
        .lean(),
      GoogleAuthUserModel.find({ isVerified: true })
        .select("expenseAppUserId name email productUpdatesUnsubscribed")
        .lean(),
      NewsletterSubscriberModel.find({})
        .select("email status source subscribedAt unsubscribedAt")
        .lean(),
      AccountDeletionRequestModel.find({ status: "PENDING" })
        .select("expenseAppUserId")
        .lean(),
      ProductAnnouncementLogModel.countDocuments({
        sentDateIST: todayIST,
        status: "SENT",
        countsTowardCooldown: { $ne: false },
      }),
      ProductAnnouncementLogModel.aggregate([
        {
          $match: {
            status: "SENT",
            countsTowardCooldown: { $ne: false },
            sentAt: { $gt: cooldownCutoff },
          },
        },
        {
          $group: {
            _id: "$email",
            lastSentAt: { $max: "$sentAt" },
          },
        },
      ]),
    ]);

  const pendingDeletionUserIds = new Set(
    pendingDeletions.map((d) => d.expenseAppUserId).filter(Boolean)
  );
  const recentSentMap = new Map();
  for (const row of recentLogs) {
    if (row?._id) recentSentMap.set(String(row._id).toLowerCase(), row.lastSentAt);
  }

  const classified = classifyRecipients({
    emailUsers,
    googleUsers,
    newsletterSubscribers,
    pendingDeletionUserIds,
    recentSentMap,
    now,
  });

  const remainingToday = Math.max(0, DAILY_LIMIT - sentTodayCount);

  return {
    todayIST,
    dailyLimit: DAILY_LIMIT,
    cooldownDays: COOLDOWN_DAYS,
    sentTodayCount,
    remainingToday,
    ...classified,
  };
};

// GET /api/v1/admin/announcements/stats (SUPER_ADMIN only)
const getAnnouncementStats = async (req, res) => {
  try {
    const [snapshot, recentBatches] = await Promise.all([
      loadEligibilitySnapshot(),
      ProductAnnouncementBatchModel.find({})
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
    ]);

    return res.status(200).json({
      status: "success",
      stats: {
        dailyLimit: snapshot.dailyLimit,
        cooldownDays: snapshot.cooldownDays,
        todayIST: snapshot.todayIST,
        sentToday: snapshot.sentTodayCount,
        remainingToday: snapshot.remainingToday,
        totalUniqueVerified: snapshot.totalUniqueVerified,
        guestSubscribersCount: snapshot.guestSubscribersCount || 0,
        convertedSubscribersCount: snapshot.convertedSubscribersCount || 0,
        unsubscribedGuestsCount: snapshot.unsubscribedGuestsCount || 0,
        eligibleCount: snapshot.eligible.length,
        onCooldownCount: snapshot.onCooldownCount,
        unsubscribedCount: snapshot.unsubscribedCount,
        pendingDeletionCount: snapshot.pendingDeletionCount,
      },
      batches: recentBatches,
      defaultSubject: DEFAULT_SUBJECT,
    });
  } catch (error) {
    console.error("getAnnouncementStats error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load announcement statistics.",
    });
  }
};

// POST /api/v1/admin/announcements/preview-test (SUPER_ADMIN only)
const sendTestAnnouncement = async (req, res) => {
  try {
    const rawSubject = (req.body?.subject || "").toString().trim();
    const customIntro = (req.body?.customIntro || "").toString().trim();
    const subject = rawSubject || DEFAULT_SUBJECT;

    const admin = await adminModel
      .findOne({ adminId: req.admin?.adminId, isActive: true })
      .select("name email")
      .lean();

    if (!admin?.email) {
      return res.status(404).json({
        status: "failed",
        message: "Super Admin email not found.",
      });
    }

    const { frontendUrl } = buildUnsubscribeUrls(admin.email);
    const emailHtml = productUpdateEmail({
      userName: admin.name || "Super Admin",
      customIntro,
      unsubscribeUrl: frontendUrl,
      isTest: true,
    });

    await sendMailThroughBrevo({
      to: admin.email,
      subject: `[TEST] ${subject}`,
      html: emailHtml,
      replyTo: process.env.EMAIL_FROM || admin.email,
    });

    await logAdminAction({
      req,
      action: "ANNOUNCEMENT_TEST_SENT",
      targetType: "announcement",
      targetId: admin.adminId || "test",
      targetLabel: admin.email,
      metadata: { subject },
    });

    return res.status(200).json({
      status: "success",
      message: `Test preview email sent to ${admin.email}! (Does not count toward daily quota or cooldown.)`,
    });
  } catch (error) {
    console.error("sendTestAnnouncement error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to send test preview email. Please check Brevo settings.",
    });
  }
};

// POST /api/v1/admin/announcements/send-batch (SUPER_ADMIN only)
const sendAnnouncementBatch = async (req, res) => {
  try {
    const flags = await getFeatureFlags();
    if (!flags.enableProductAnnouncements) {
      return res.status(503).json({
        status: "failed",
        message: "Product announcements are currently disabled via Feature Flags.",
      });
    }
    const rawSubject = (req.body?.subject || "").toString().trim();
    const customIntro = (req.body?.customIntro || "").toString().trim();
    const requestedRaw = Number(req.body?.batchSize) || DAILY_LIMIT;
    const subject = rawSubject || DEFAULT_SUBJECT;

    if (subject.length > 160) {
      return res.status(400).json({
        status: "failed",
        message: "Email subject cannot exceed 160 characters.",
      });
    }
    if (customIntro.length > 1000) {
      return res.status(400).json({
        status: "failed",
        message: "Intro message cannot exceed 1000 characters.",
      });
    }

    const snapshot = await loadEligibilitySnapshot();
    if (snapshot.remainingToday <= 0) {
      return res.status(429).json({
        status: "failed",
        message: `Daily limit of ${DAILY_LIMIT} announcement emails reached for today (${snapshot.todayIST} IST). Please send the next batch tomorrow.`,
      });
    }

    if (snapshot.eligible.length === 0) {
      return res.status(400).json({
        status: "failed",
        message: "No eligible verified users available right now (all are either on 60-day cooldown, unsubscribed, or pending deletion).",
      });
    }

    const safeCount = Math.min(
      Math.max(1, Math.floor(requestedRaw)),
      DAILY_LIMIT,
      snapshot.remainingToday,
      snapshot.eligible.length
    );

    const targets = snapshot.eligible.slice(0, safeCount);
    const admin = await adminModel
      .findOne({ adminId: req.admin?.adminId })
      .select("adminId name email")
      .lean();
    const sentBy = {
      adminId: admin?.adminId || req.admin?.adminId,
      name: admin?.name || "Super Admin",
      email: admin?.email || "",
    };

    const nanoid = customAlphabet(alphabet, 12);
    const batchId = `ann_${nanoid()}`;
    let sentCount = 0;
    let failedCount = 0;

    for (const recipient of targets) {
      try {
        const { frontendUrl } = buildUnsubscribeUrls(recipient.email);
        const emailHtml = productUpdateEmail({
          userName: recipient.userName,
          customIntro,
          unsubscribeUrl: frontendUrl,
          isTest: false,
        });

        await sendMailThroughBrevo({
          to: recipient.email,
          subject,
          html: emailHtml,
          replyTo: process.env.EMAIL_FROM || undefined,
          headers: {
            "List-Unsubscribe": `<${frontendUrl}>, <mailto:${process.env.EMAIL_FROM || "info.prakash.company@gmail.com"}?subject=unsubscribe>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });

        await ProductAnnouncementLogModel.create({
          batchId,
          email: recipient.email,
          expenseAppUserId: recipient.expenseAppUserId,
          userName: recipient.userName,
          authProvider: recipient.authProvider,
          subject,
          status: "SENT",
          sentDateIST: snapshot.todayIST,
          sentAt: new Date(),
          sentBy,
        });
        sentCount++;
      } catch (sendErr) {
        failedCount++;
        await ProductAnnouncementLogModel.create({
          batchId,
          email: recipient.email,
          expenseAppUserId: recipient.expenseAppUserId,
          userName: recipient.userName,
          authProvider: recipient.authProvider,
          subject,
          status: "FAILED",
          errorMessage: sendErr.message || "Email send failed",
          sentDateIST: snapshot.todayIST,
          sentAt: new Date(),
          sentBy,
        });
      }

      // Small throttle delay to stay gentle with Brevo API rate limits
      await sleep(120);
    }

    const batchDoc = await ProductAnnouncementBatchModel.create({
      batchId,
      subject,
      customIntro,
      requestedCount: safeCount,
      sentCount,
      failedCount,
      sentDateIST: snapshot.todayIST,
      sentBy,
    });

    await logAdminAction({
      req,
      action: "ANNOUNCEMENT_BATCH_SENT",
      targetType: "announcement",
      targetId: batchId,
      targetLabel: `${sentCount} sent / ${failedCount} failed`,
      metadata: { subject, requestedCount: safeCount, sentCount, failedCount },
    });

    return res.status(200).json({
      status: "success",
      message: `Batch complete! Sent ${sentCount} email${sentCount === 1 ? "" : "s"}${failedCount > 0 ? ` (${failedCount} failed — eligible for retry)` : ""}.`,
      batch: batchDoc,
    });
  } catch (error) {
    console.error("sendAnnouncementBatch error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to send announcement batch.",
    });
  }
};

/**
 * Pure helper to parse comma/semicolon/newline-separated email list,
 * deduplicate case-insensitively, and split into valid vs invalid entries.
 */
const parseSelectedEmails = (rawInput) => {
  const tokens = Array.isArray(rawInput)
    ? rawInput.map((item) => String(item || ""))
    : String(rawInput || "").split(/[,;\r\n]+/);

  const seen = new Set();
  const validEmails = [];
  const invalidEmails = [];
  let duplicateCount = 0;

  for (const token of tokens) {
    const cleaned = token.trim().toLowerCase();
    if (!cleaned) continue;
    if (!validator.isEmail(cleaned)) {
      if (!invalidEmails.includes(cleaned)) invalidEmails.push(cleaned);
      continue;
    }
    if (seen.has(cleaned)) {
      duplicateCount++;
      continue;
    }
    seen.add(cleaned);
    validEmails.push(cleaned);
  }

  return { validEmails, invalidEmails, duplicateCount };
};

// POST /api/v1/admin/announcements/send-selected (SUPER_ADMIN only)
const sendSelectedAnnouncements = async (req, res) => {
  try {
    const flags = await getFeatureFlags();
    if (!flags.enableProductAnnouncements) {
      return res.status(503).json({
        status: "failed",
        message: "Product announcements are currently disabled via Feature Flags.",
      });
    }
    const rawEmails = req.body?.emails;
    const rawSubject = (req.body?.subject || "").toString().trim();
    const customIntro = (req.body?.customIntro || "").toString().trim();
    const isTestPreview = Boolean(req.body?.isTestPreview);
    const countsTowardCooldown = Boolean(req.body?.countsTowardCooldown);
    const subject = rawSubject || DEFAULT_SUBJECT;

    if (subject.length > 160) {
      return res.status(400).json({
        status: "failed",
        message: "Email subject cannot exceed 160 characters.",
      });
    }
    if (customIntro.length > 1000) {
      return res.status(400).json({
        status: "failed",
        message: "Intro message cannot exceed 1000 characters.",
      });
    }

    const { validEmails, invalidEmails, duplicateCount } = parseSelectedEmails(rawEmails);

    if (validEmails.length === 0) {
      return res.status(400).json({
        status: "failed",
        message:
          invalidEmails.length > 0
            ? `No valid email addresses found (${invalidEmails.length} invalid).`
            : "Please enter at least one valid email address.",
        invalidEmails,
      });
    }

    if (validEmails.length > MAX_SELECTED_EMAILS) {
      return res.status(400).json({
        status: "failed",
        message: `You can send to at most ${MAX_SELECTED_EMAILS} selected email addresses per request (found ${validEmails.length}).`,
      });
    }

    const todayIST = getTodayIST();
    if (countsTowardCooldown) {
      const sentTodayCount = await ProductAnnouncementLogModel.countDocuments({
        sentDateIST: todayIST,
        status: "SENT",
        countsTowardCooldown: { $ne: false },
      });
      const remainingToday = Math.max(0, DAILY_LIMIT - sentTodayCount);
      if (validEmails.length > remainingToday) {
        return res.status(429).json({
          status: "failed",
          message: `Only ${remainingToday} daily quota email${remainingToday === 1 ? "" : "s"} remaining today (${sentTodayCount}/${DAILY_LIMIT}). Uncheck "Count toward 60-day cooldown & daily quota" for test sends or send fewer addresses.`,
        });
      }
    }

    const [emailUsers, googleUsers, admin] = await Promise.all([
      userModel
        .find({ email: { $in: validEmails } })
        .select("expenseAppUserId name email")
        .lean(),
      GoogleAuthUserModel.find({ email: { $in: validEmails } })
        .select("expenseAppUserId name email")
        .lean(),
      adminModel
        .findOne({ adminId: req.admin?.adminId })
        .select("adminId name email")
        .lean(),
    ]);

    const userMap = new Map();
    for (const u of emailUsers) {
      const key = String(u.email || "").trim().toLowerCase();
      if (key) {
        userMap.set(key, {
          userName: u.name || "User",
          expenseAppUserId: u.expenseAppUserId || null,
          authProvider: "EMAIL",
        });
      }
    }
    for (const g of googleUsers) {
      const key = String(g.email || "").trim().toLowerCase();
      if (key && !userMap.has(key)) {
        userMap.set(key, {
          userName: g.name || "User",
          expenseAppUserId: g.expenseAppUserId || null,
          authProvider: "GOOGLE",
        });
      }
    }

    const sentBy = {
      adminId: admin?.adminId || req.admin?.adminId,
      name: admin?.name || "Super Admin",
      email: admin?.email || "",
    };

    const finalSubject = isTestPreview && !subject.startsWith("[TEST]")
      ? `[TEST] ${subject}`
      : subject;

    const nanoid = customAlphabet(alphabet, 12);
    const batchId = `sel_${nanoid()}`;
    let sentCount = 0;
    let failedCount = 0;
    const results = [];

    for (const email of validEmails) {
      const matched = userMap.get(email) || {
        userName: "User",
        expenseAppUserId: null,
        authProvider: "MANUAL",
      };
      try {
        const { frontendUrl } = buildUnsubscribeUrls(email);
        const emailHtml = productUpdateEmail({
          userName: matched.userName,
          customIntro,
          unsubscribeUrl: frontendUrl,
          isTest: isTestPreview,
        });

        await sendMailThroughBrevo({
          to: email,
          subject: finalSubject,
          html: emailHtml,
          replyTo: process.env.EMAIL_FROM || admin?.email || undefined,
          headers: {
            "List-Unsubscribe": `<${frontendUrl}>, <mailto:${process.env.EMAIL_FROM || "info.prakash.company@gmail.com"}?subject=unsubscribe>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });

        await ProductAnnouncementLogModel.create({
          batchId,
          email,
          expenseAppUserId: matched.expenseAppUserId,
          userName: matched.userName,
          authProvider: matched.authProvider,
          sendType: "SELECTED",
          countsTowardCooldown,
          subject: finalSubject,
          status: "SENT",
          sentDateIST: todayIST,
          sentAt: new Date(),
          sentBy,
        });

        sentCount++;
        results.push({
          email,
          userName: matched.userName,
          authProvider: matched.authProvider,
          status: "SENT",
          errorMessage: "",
        });
      } catch (sendErr) {
        failedCount++;
        await ProductAnnouncementLogModel.create({
          batchId,
          email,
          expenseAppUserId: matched.expenseAppUserId,
          userName: matched.userName,
          authProvider: matched.authProvider,
          sendType: "SELECTED",
          countsTowardCooldown,
          subject: finalSubject,
          status: "FAILED",
          errorMessage: sendErr.message || "Email send failed",
          sentDateIST: todayIST,
          sentAt: new Date(),
          sentBy,
        });

        results.push({
          email,
          userName: matched.userName,
          authProvider: matched.authProvider,
          status: "FAILED",
          errorMessage: sendErr.message || "Email send failed",
        });
      }

      await sleep(120);
    }

    const batchDoc = await ProductAnnouncementBatchModel.create({
      batchId,
      subject: finalSubject,
      customIntro,
      requestedCount: validEmails.length,
      sentCount,
      failedCount,
      sentDateIST: todayIST,
      sendType: "SELECTED",
      countsTowardCooldown,
      isTestPreview,
      sentBy,
    });

    await logAdminAction({
      req,
      action: "ANNOUNCEMENT_SELECTED_SENT",
      targetType: "announcement",
      targetId: batchId,
      targetLabel: `${sentCount}/${validEmails.length} selected sent`,
      metadata: { subject: finalSubject, sentCount, failedCount, isTestPreview },
    });

    return res.status(200).json({
      status: "success",
      message: `Selected send complete! Sent ${sentCount} of ${validEmails.length} email${validEmails.length === 1 ? "" : "s"}${failedCount > 0 ? ` (${failedCount} failed)` : ""}${invalidEmails.length > 0 ? `, ${invalidEmails.length} invalid skipped` : ""}.`,
      batch: batchDoc,
      results,
      invalidEmails,
      duplicateCount,
    });
  } catch (error) {
    console.error("sendSelectedAnnouncements error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to send selected email announcements.",
    });
  }
};

// GET /api/v1/admin/announcements/logs?batchId=&limit= (SUPER_ADMIN only)
const getAnnouncementLogs = async (req, res) => {
  try {
    const { batchId } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 250);
    const filter = batchId ? { batchId: String(batchId) } : {};

    const logs = await ProductAnnouncementLogModel.find(filter)
      .sort({ sentAt: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({
      status: "success",
      logs,
    });
  } catch (error) {
    console.error("getAnnouncementLogs error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch announcement logs.",
    });
  }
};

/**
 * Pure helper to merge and deduplicate unsubscribed users across Email & Google collections.
 */
const collectUnsubscribedUsers = ({ emailUsers = [], googleUsers = [], guestSubscribers = [] }) => {
  const byEmail = new Map();

  const upsert = (u, provider) => {
    const email = String(u.email || "").trim().toLowerCase();
    if (!email) return;
    const unsubAt = u.productUpdatesUnsubscribedAt
      ? new Date(u.productUpdatesUnsubscribedAt)
      : null;

    if (byEmail.has(email)) {
      const existing = byEmail.get(email);
      if (!existing.authProviders.includes(provider)) {
        existing.authProviders.push(provider);
      }
      if ((!existing.userName || existing.userName === "User") && u.name) {
        existing.userName = u.name;
      }
      if (!existing.expenseAppUserId && u.expenseAppUserId) {
        existing.expenseAppUserId = u.expenseAppUserId;
      }
      if (u.isVerified) existing.isVerified = true;
      if (
        unsubAt &&
        (!existing.unsubscribedAt || unsubAt > new Date(existing.unsubscribedAt))
      ) {
        existing.unsubscribedAt = unsubAt;
      }
    } else {
      byEmail.set(email, {
        email,
        userName: u.name || "User",
        expenseAppUserId: u.expenseAppUserId || null,
        authProviders: [provider],
        isVerified: Boolean(u.isVerified),
        unsubscribedAt: unsubAt,
      });
    }
  };

  for (const u of emailUsers) upsert(u, "EMAIL");
  for (const g of googleUsers) upsert(g, "GOOGLE");
  for (const s of guestSubscribers) {
    upsert(
      {
        email: s.email,
        name: "Guest Subscriber",
        expenseAppUserId: null,
        isVerified: false,
        productUpdatesUnsubscribedAt: s.unsubscribedAt || null,
      },
      "SUBSCRIBER"
    );
  }

  return Array.from(byEmail.values()).sort((a, b) => {
    if (a.unsubscribedAt && b.unsubscribedAt) {
      return new Date(b.unsubscribedAt) - new Date(a.unsubscribedAt);
    }
    if (a.unsubscribedAt && !b.unsubscribedAt) return -1;
    if (!a.unsubscribedAt && b.unsubscribedAt) return 1;
    return a.email.localeCompare(b.email);
  });
};

// GET /api/v1/admin/announcements/unsubscribed?search= (SUPER_ADMIN only)
const getUnsubscribedUsers = async (req, res) => {
  try {
    const search = String(req.query?.search || "").trim().toLowerCase();

    const [emailUsers, googleUsers, unsubGuests] = await Promise.all([
      userModel
        .find({ productUpdatesUnsubscribed: true })
        .select("expenseAppUserId name email isVerified productUpdatesUnsubscribedAt")
        .lean(),
      GoogleAuthUserModel.find({ productUpdatesUnsubscribed: true })
        .select("expenseAppUserId name email isVerified productUpdatesUnsubscribedAt")
        .lean(),
      NewsletterSubscriberModel.find({ status: "UNSUBSCRIBED" })
        .select("email unsubscribedAt")
        .lean(),
    ]);

    let users = collectUnsubscribedUsers({
      emailUsers,
      googleUsers,
      guestSubscribers: unsubGuests,
    });
    const total = users.length;

    if (search) {
      users = users.filter((u) =>
        [u.userName, u.email, u.expenseAppUserId, ...(u.authProviders || [])].some((v) =>
          String(v || "").toLowerCase().includes(search)
        )
      );
    }

    return res.status(200).json({
      status: "success",
      total,
      users,
    });
  } catch (error) {
    console.error("getUnsubscribedUsers error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load unsubscribed users.",
    });
  }
};

/**
 * GET /api/v1/admin/announcements/guest-subscribers?search= (SUPER_ADMIN only)
 * Returns active newsletter subscribers whose email is NOT registered as a user
 * in either email/password or Google OAuth collections.
 */
const getGuestSubscribers = async (req, res) => {
  try {
    const search = String(req.query?.search || "").trim().toLowerCase();
    const cooldownCutoff = new Date(Date.now() - COOLDOWN_MS);

    const [subscribers, emailUsers, googleUsers, recentLogs] = await Promise.all([
      NewsletterSubscriberModel.find({ status: "SUBSCRIBED" })
        .sort({ subscribedAt: -1 })
        .lean(),
      userModel.find({}).select("email").lean(),
      GoogleAuthUserModel.find({}).select("email").lean(),
      ProductAnnouncementLogModel.aggregate([
        {
          $match: {
            status: "SENT",
            countsTowardCooldown: { $ne: false },
            sentAt: { $gt: cooldownCutoff },
          },
        },
        { $group: { _id: "$email", lastSentAt: { $max: "$sentAt" } } },
      ]),
    ]);

    const registeredSet = new Set();
    for (const u of emailUsers) {
      if (u.email) registeredSet.add(String(u.email).trim().toLowerCase());
    }
    for (const g of googleUsers) {
      if (g.email) registeredSet.add(String(g.email).trim().toLowerCase());
    }
    const recentSentMap = new Map(
      recentLogs.filter((r) => r?._id).map((r) => [String(r._id).toLowerCase(), r.lastSentAt])
    );

    let convertedCount = 0;
    let guestSubscribers = [];

    for (const sub of subscribers) {
      const email = String(sub.email || "").trim().toLowerCase();
      if (!email) continue;
      if (registeredSet.has(email)) {
        convertedCount++;
        continue;
      }
      const lastSentAt = recentSentMap.get(email) || null;
      guestSubscribers.push({
        _id: sub._id,
        email,
        source: sub.source || "LANDING_PAGE",
        status: sub.status,
        subscribedAt: sub.subscribedAt || sub.createdAt,
        lastSentAt,
        eligibleForNextBatch: !lastSentAt,
      });
    }

    const total = guestSubscribers.length;
    if (search) {
      guestSubscribers = guestSubscribers.filter((g) =>
        [g.email, g.source].some((v) => String(v || "").toLowerCase().includes(search))
      );
    }

    return res.status(200).json({
      status: "success",
      total,
      convertedCount,
      totalActiveSubscribers: subscribers.length,
      subscribers: guestSubscribers,
    });
  } catch (error) {
    console.error("getGuestSubscribers error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load guest subscribers.",
    });
  }
};

// GET /api/v1/users/email-unsubscribe?token=... (PUBLIC — 1-click signed link)
const handleUnsubscribeByToken = async (req, res) => {
  try {
    const token = req.query?.token || req.body?.token;
    const email = verifyUnsubscribeToken(token);

    if (!email) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or corrupted unsubscribe link.",
      });
    }

    const now = new Date();
    await Promise.all([
      userModel.updateMany(
        { email },
        { $set: { productUpdatesUnsubscribed: true, productUpdatesUnsubscribedAt: now } }
      ),
      GoogleAuthUserModel.updateMany(
        { email },
        { $set: { productUpdatesUnsubscribed: true, productUpdatesUnsubscribedAt: now } }
      ),
      NewsletterSubscriberModel.updateMany(
        { email },
        { $set: { status: "UNSUBSCRIBED", unsubscribedAt: now } }
      ),
    ]);

    return res.status(200).json({
      status: "success",
      email,
      message: "You have been unsubscribed from ExpensePro product update emails.",
    });
  } catch (error) {
    console.error("handleUnsubscribeByToken error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to process unsubscribe request.",
    });
  }
};

// GET /api/v1/users/email-preferences (AUTH)
const getEmailPreferences = async (req, res) => {
  try {
    const email = String(req.user?.email || "").trim().toLowerCase();
    const [emailUser, googleUser] = await Promise.all([
      userModel.findOne({ expenseAppUserId: req.user?.expenseAppUserId }).select("productUpdatesUnsubscribed email").lean(),
      GoogleAuthUserModel.findOne({ expenseAppUserId: req.user?.expenseAppUserId }).select("productUpdatesUnsubscribed email").lean(),
    ]);

    const record = emailUser || googleUser;
    return res.status(200).json({
      status: "success",
      email: record?.email || email,
      productUpdatesEnabled: !Boolean(record?.productUpdatesUnsubscribed),
    });
  } catch (error) {
    console.error("getEmailPreferences error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load email preferences.",
    });
  }
};

// POST /api/v1/users/email-preferences (AUTH)
const updateEmailPreferences = async (req, res) => {
  try {
    const productUpdatesEnabled = Boolean(req.body?.productUpdatesEnabled);
    const unsubscribed = !productUpdatesEnabled;
    const now = unsubscribed ? new Date() : null;

    const [emailUser, googleUser] = await Promise.all([
      userModel.findOne({ expenseAppUserId: req.user?.expenseAppUserId }).select("email").lean(),
      GoogleAuthUserModel.findOne({ expenseAppUserId: req.user?.expenseAppUserId }).select("email").lean(),
    ]);

    const targetEmail = (emailUser?.email || googleUser?.email || req.user?.email || "")
      .trim()
      .toLowerCase();

    const updates = {
      productUpdatesUnsubscribed: unsubscribed,
      productUpdatesUnsubscribedAt: now,
    };

    const filter = targetEmail ? { email: targetEmail } : { expenseAppUserId: req.user?.expenseAppUserId };
    await Promise.all([
      userModel.updateMany(filter, { $set: updates }),
      GoogleAuthUserModel.updateMany(filter, { $set: updates }),
      ...(targetEmail
        ? [
            NewsletterSubscriberModel.updateMany(
              { email: targetEmail },
              {
                $set: unsubscribed
                  ? { status: "UNSUBSCRIBED", unsubscribedAt: now }
                  : { status: "SUBSCRIBED", unsubscribedAt: null },
              }
            ),
          ]
        : []),
    ]);

    return res.status(200).json({
      status: "success",
      productUpdatesEnabled,
      message: productUpdatesEnabled
        ? "Subscribed to ExpensePro product update emails."
        : "Unsubscribed from ExpensePro product update emails.",
    });
  } catch (error) {
    console.error("updateEmailPreferences error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update email preferences.",
    });
  }
};

module.exports = {
  DAILY_LIMIT,
  MAX_SELECTED_EMAILS,
  COOLDOWN_DAYS,
  classifyRecipients,
  collectUnsubscribedUsers,
  parseSelectedEmails,
  getAnnouncementStats,
  sendTestAnnouncement,
  sendAnnouncementBatch,
  sendSelectedAnnouncements,
  getAnnouncementLogs,
  getUnsubscribedUsers,
  getGuestSubscribers,
  handleUnsubscribeByToken,
  getEmailPreferences,
  updateEmailPreferences,
};
