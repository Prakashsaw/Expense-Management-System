const { escapeHtml, wrapEmailTemplate } = require("./emailLayoutHelper");
const CLIENT_URL = require("../baseURL");

const deletionRequestedUserEmail = ({ userName, scheduledDateText, reason = "" }) => {
  const safeReason = escapeHtml(reason.trim());
  const reasonBlock = safeReason
    ? `<p style="font-size:14px;color:#475569;"><strong>Reason:</strong> ${safeReason}</p>`
    : "";

  const bodyHtml = `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(userName)}</strong>,</p>
    <p>We received your request to permanently delete your <strong>ExpensePro</strong> account and all associated personal data (transactions, budgets, categories, bill reminders, savings goals, and profile).</p>
    <div style="background:#fef2f2;border-left:4px solid #ef4444;border-radius:8px;padding:16px;margin:20px 0;">
      <strong style="color:#991b1b;">Scheduled Permanent Deletion Date:</strong>
      <div style="font-size:18px;font-weight:800;color:#dc2626;margin-top:4px;">${escapeHtml(scheduledDateText)}</div>
    </div>
    ${reasonBlock}
    <p>We will send you a daily reminder until then. If you change your mind, simply sign in and cancel the deletion request from <strong>My Profile &rarr; Security &amp; Password</strong>.</p>
    <p style="text-align:center;margin:24px 0;">
      <a href="${CLIENT_URL}/user/user-profile?tab=security" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:600;">Login &amp; Cancel Deletion</a>
    </p>`;

  return wrapEmailTemplate({
    title: "Account Deletion Scheduled",
    headerBg: "linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)",
    headerTitle: "Account Deletion Scheduled (7 Days)",
    bodyHtml,
  });
};

const deletionDailyReminderEmail = ({ userName, daysRemaining, scheduledDateText }) => {
  const dayLabel = daysRemaining === 1 ? "1 day" : `${daysRemaining} days`;
  const bodyHtml = `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(userName)}</strong>,</p>
    <p>This is your daily reminder that your <strong>ExpensePro</strong> account and all associated data are scheduled for <strong>permanent deletion in ${escapeHtml(dayLabel)}</strong>.</p>
    <div style="background:#fef3c7;border-left:4px solid #f59e0b;border-radius:8px;padding:16px;margin:20px 0;">
      <strong style="color:#92400e;">Deletion Date:</strong>
      <div style="font-size:17px;font-weight:800;color:#b45309;margin-top:4px;">${escapeHtml(scheduledDateText)}</div>
    </div>
    <p>If you want to keep your account and data, log in before the deletion date and click <strong>Cancel Deletion Request</strong> in <strong>My Profile &rarr; Security &amp; Password</strong>.</p>
    <p style="text-align:center;margin:24px 0;">
      <a href="${CLIENT_URL}/user/user-profile?tab=security" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:600;">Login &amp; Cancel Request</a>
    </p>`;

  return wrapEmailTemplate({
    title: `Account Deletion Reminder (${dayLabel} left)`,
    headerBg: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
    headerTitle: `Reminder: ${dayLabel} Until Deletion`,
    bodyHtml,
  });
};

const deletionCancelledEmail = ({ userName }) => {
  const bodyHtml = `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(userName)}</strong>,</p>
    <p>Your account deletion request has been <strong style="color:#10b981;">cancelled</strong>. Your account and all your financial records remain completely safe and intact.</p>
    <p>No further deletion reminders will be sent.</p>`;

  return wrapEmailTemplate({
    title: "Account Deletion Cancelled",
    headerBg: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    headerTitle: "Account Deletion Cancelled",
    bodyHtml,
  });
};

const deletionCompletedEmail = ({ userName }) => {
  const bodyHtml = `<p>Hi <strong>${escapeHtml(userName)}</strong>,</p>
    <p>As scheduled, your <strong>ExpensePro</strong> account and all personal financial records have been permanently deleted (and your identity anonymized in any shared expense groups).</p>
    <p>Thank you for using ExpensePro. You are always welcome to create a new account in the future.</p>`;

  return wrapEmailTemplate({
    title: "Account Permanently Deleted",
    headerBg: "linear-gradient(135deg, #334155 0%, #0f172a 100%)",
    headerTitle: "Account Permanently Deleted",
    bodyHtml,
  });
};

const deletionAdminAlertEmail = ({
  adminName,
  action, // "REQUESTED" | "CANCELLED" | "COMPLETED"
  userName,
  userEmail,
  scheduledDateText,
  reason = "",
}) => {
  const titleMap = {
    REQUESTED: "User Requested Account Deletion",
    CANCELLED: "User Cancelled Account Deletion",
    COMPLETED: "User Account Deletion Completed",
  };
  const headerMap = {
    REQUESTED: "linear-gradient(135deg, #f59e0b 0%, #dc2626 100%)",
    CANCELLED: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    COMPLETED: "linear-gradient(135deg, #334155 0%, #0f172a 100%)",
  };
  const safeReason = escapeHtml(reason.trim());
  const bodyHtml = `<p>Hi <strong style="color:#4f46e5;">${escapeHtml(adminName || "Admin")}</strong>,</p>
    <p>Update regarding a user account in the <strong>Expense Management System</strong>:</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:18px 0;font-size:14px;">
      <p style="margin:0 0 6px;"><strong>Event:</strong> ${escapeHtml(titleMap[action] || action)}</p>
      <p style="margin:0 0 6px;"><strong>User:</strong> ${escapeHtml(userName)} (${escapeHtml(userEmail)})</p>
      ${scheduledDateText ? `<p style="margin:0 0 6px;"><strong>Scheduled Deletion Date:</strong> ${escapeHtml(scheduledDateText)}</p>` : ""}
      ${safeReason ? `<p style="margin:0;"><strong>Reason:</strong> ${safeReason}</p>` : ""}
    </div>
    <p style="text-align:center;margin:22px 0;">
      <a href="${CLIENT_URL}/admin/login" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:11px 24px;border-radius:10px;font-weight:600;">Open Admin Console</a>
    </p>`;

  return wrapEmailTemplate({
    title: titleMap[action] || "Account Deletion Update",
    headerBg: headerMap[action] || headerMap.REQUESTED,
    headerTitle: titleMap[action] || "Account Deletion Update",
    bodyHtml,
  });
};

module.exports = {
  deletionRequestedUserEmail,
  deletionDailyReminderEmail,
  deletionCancelledEmail,
  deletionCompletedEmail,
  deletionAdminAlertEmail,
};
