const express = require("express");
const {
  requestAdminAccess,
  adminLogin,
  getDashboardData,
  getAdminProfile,
  updateAdminName,
  updateAdminPhone,
  sendOTPForAdminPhoneVerification,
  verifyAdminPhoneOTP,
  getAdminRequests,
  approveAdminRequest,
  rejectAdminRequest,
  getContactMessages,
  replyToContactMessage,
  deleteContactMessage,
  requestSelfDeactivation,
  cancelSelfDeactivationRequest,
  superAdminDeactivateAdmin,
  superAdminReactivateAdmin,
  approveDeactivationRequest,
  rejectDeactivationRequest,
  getDeletionRequests,
} = require("../controllers/adminController");

const {
  getAnnouncementStats,
  sendTestAnnouncement,
  sendAnnouncementBatch,
  sendSelectedAnnouncements,
  getAnnouncementLogs,
  getUnsubscribedUsers,
  getGuestSubscribers,
} = require("../controllers/announcementController");

const {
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
} = require("../controllers/adminTwoFactorController");

const {
  getAuditLogs,
  exportAuditLogsCsv,
  getSystemHealth,
  refreshFxCacheNow,
  getPlatformMetrics,
  getSecuritySummary,
  revokeAdminSession,
  revokeAllSessionsForAdmin,
  getAdminFeatureFlags,
  updateAdminFeatureFlags,
  getUser360Summary,
  suspendUserAccount,
  unsuspendUserAccount,
  updateContactMessageMeta,
} = require("../controllers/adminOpsController");

const checkAdminAuth = require("../middleware/adminAuth");
const { checkSuperAdmin } = require("../middleware/adminAuth");

//router object
const router = express.Router();

// Public admin routes
router.post("/request-access", requestAdminAccess);
router.post("/login", adminLogin);
router.post("/login/verify-2fa", verifyAdmin2FA);
router.post("/login/resend-otp", resendAdminLoginOtp);
router.post("/refresh-token", refreshAdminToken);
router.post("/logout", adminLogout);

// Protected admin routes (require valid admin JWT — rejects 2FA challenge tokens)
router.use(checkAdminAuth);

// Two-Factor Authentication (TOTP Authenticator App + Backup Codes)
router.get("/2fa/status", getTwoFactorStatus);
router.post("/2fa/totp/setup", startTotpSetup);
router.post("/2fa/totp/verify-setup", verifyTotpSetup);
router.post("/2fa/backup-codes/regenerate", regenerateBackupCodes);
router.post("/2fa/totp/disable", disableTotp);

router.post("/dashboard", getDashboardData);
router.post("/profile", getAdminProfile);
router.put("/update-name", updateAdminName);
router.put("/update-phone", updateAdminPhone);
router.post("/send-phone-otp", sendOTPForAdminPhoneVerification);
router.post("/verify-phone-otp", verifyAdminPhoneOTP);

// Admin self-deactivation request (routed to Super Admin for approval)
router.post("/deactivation-request", requestSelfDeactivation);
router.delete("/deactivation-request", cancelSelfDeactivationRequest);

// Read-only views accessible to all active admins
router.get("/requests", getAdminRequests);
router.get("/contact-messages", getContactMessages);
router.post("/contact-messages/:messageId/reply", replyToContactMessage);
router.delete("/contact-messages/:messageId", deleteContactMessage);

// SUPER ADMIN ONLY lifecycle controls & user deletion requests visibility
router.get("/deletion-requests", checkSuperAdmin, getDeletionRequests);

// SUPER ADMIN ONLY product update announcements (50/day cap, 60-day cooldown)
router.get("/announcements/stats", checkSuperAdmin, getAnnouncementStats);
router.post("/announcements/preview-test", checkSuperAdmin, sendTestAnnouncement);
router.post("/announcements/send-batch", checkSuperAdmin, sendAnnouncementBatch);
router.post("/announcements/send-selected", checkSuperAdmin, sendSelectedAnnouncements);
router.get("/announcements/logs", checkSuperAdmin, getAnnouncementLogs);
router.get("/announcements/unsubscribed", checkSuperAdmin, getUnsubscribedUsers);
router.get("/announcements/guest-subscribers", checkSuperAdmin, getGuestSubscribers);
router.post("/requests/:adminId/approve", checkSuperAdmin, approveAdminRequest);
router.delete("/requests/:adminId/reject", checkSuperAdmin, rejectAdminRequest);
router.put("/admins/:adminId/deactivate", checkSuperAdmin, superAdminDeactivateAdmin);
router.put("/admins/:adminId/reactivate", checkSuperAdmin, superAdminReactivateAdmin);
router.post("/admins/:adminId/reset-2fa", checkSuperAdmin, superAdminResetTwoFactor);
router.post("/deactivation-requests/:adminId/approve", checkSuperAdmin, approveDeactivationRequest);
router.post("/deactivation-requests/:adminId/reject", checkSuperAdmin, rejectDeactivationRequest);

// ============================================================
// A1 — Immutable Admin Audit Logs (ADMIN: own, SUPER_ADMIN: all)
// ============================================================
router.get("/audit-logs", getAuditLogs);
router.get("/audit-logs/export", checkSuperAdmin, exportAuditLogsCsv);

// A2 — System Health, Cron Heartbeats & Cache Monitor
router.get("/system-health", getSystemHealth);
router.post("/system-health/refresh-fx", checkSuperAdmin, refreshFxCacheNow);

// A3 — Platform Feature Adoption & Engagement Analytics
router.get("/platform-metrics", getPlatformMetrics);

// B1 — Active Admin Sessions & Security Center
router.get("/security/summary", getSecuritySummary);
router.delete("/sessions/:sessionId", revokeAdminSession);
router.post("/sessions/revoke-all", revokeAllSessionsForAdmin);

// B2 — Dynamic Feature Flags & Maintenance Controls (SUPER_ADMIN writes)
router.get("/feature-flags", checkSuperAdmin, getAdminFeatureFlags);
router.put("/feature-flags", checkSuperAdmin, updateAdminFeatureFlags);

// C1 — Privacy-Safe User 360 Summary & Account Suspension
router.get("/users/:userId/summary", getUser360Summary);
router.put("/users/:userId/suspend", checkSuperAdmin, suspendUserAccount);
router.put("/users/:userId/unsuspend", checkSuperAdmin, unsuspendUserAccount);

// C2 — Contact Inbox Ticket Status & Internal Notes
router.patch("/contact-messages/:messageId/meta", updateContactMessageMeta);

module.exports = router;
