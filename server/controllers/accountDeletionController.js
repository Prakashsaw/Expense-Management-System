const bcrypt = require("bcrypt");
const { customAlphabet } = require("nanoid");
const AccountDeletionRequestModel = require("../models/accountDeletionRequestModel");
const userModel = require("../models/userModel");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const sendMailThroughBrevo = require("../services/brevoEmailService");
const {
  deletionRequestedUserEmail,
  deletionCancelledEmail,
} = require("../utils/emailTemplates/accountDeletionEmails");
const {
  notifyAllActiveAdmins,
  formatISTDate,
  getTodayIST,
} = require("../services/accountDeletionScheduler");

const alphabet =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

// GET /api/v1/users/account-deletion-status
const getAccountDeletionStatus = async (req, res) => {
  try {
    const pending = await AccountDeletionRequestModel.findOne({
      expenseAppUserId: req.user.expenseAppUserId,
      status: "PENDING",
    }).lean();

    return res.status(200).json({
      status: "success",
      deletionRequest: pending || null,
    });
  } catch (error) {
    console.error("getAccountDeletionStatus error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to check account deletion status.",
    });
  }
};

// POST /api/v1/users/request-account-deletion
const requestAccountDeletion = async (req, res) => {
  try {
    const expenseAppUserId = req.user.expenseAppUserId;
    const { password = "", confirmText = "", reason = "" } = req.body;

    // Check existing pending request
    const existing = await AccountDeletionRequestModel.findOne({
      expenseAppUserId,
      status: "PENDING",
    });
    if (existing) {
      return res.status(400).json({
        status: "failed",
        message: "You already have a pending account deletion request.",
        deletionRequest: existing,
      });
    }

    // Locate user in EMAIL or GOOGLE collection
    const emailUser = await userModel.findOne({ expenseAppUserId });
    const googleUser = emailUser
      ? null
      : await GoogleAuthUserModel.findOne({ expenseAppUserId });

    if (!emailUser && !googleUser) {
      return res.status(404).json({
        status: "failed",
        message: "User account not found.",
      });
    }

    // Verify identity: current password for EMAIL users, exact "DELETE" for GOOGLE users
    if (emailUser) {
      if (!password) {
        return res.status(400).json({
          status: "failed",
          message: "Please enter your current password to confirm account deletion.",
        });
      }
      const isMatch = await bcrypt.compare(password, emailUser.password);
      if (!isMatch) {
        return res.status(401).json({
          status: "failed",
          message: "Incorrect password. Account deletion request not submitted.",
        });
      }
    } else {
      if (String(confirmText).trim().toUpperCase() !== "DELETE") {
        return res.status(400).json({
          status: "failed",
          message: 'Please type "DELETE" to confirm account deletion.',
        });
      }
    }

    const activeUser = emailUser || googleUser;
    const scheduledDeletionAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const scheduledDateText = formatISTDate(scheduledDeletionAt);
    const nanoid = customAlphabet(alphabet, 12);

    const requestDoc = new AccountDeletionRequestModel({
      requestId: nanoid(),
      expenseAppUserId,
      userEmail: activeUser.email,
      userName: activeUser.name || "User",
      authProvider: emailUser ? "EMAIL" : "GOOGLE",
      reason: String(reason || "").trim(),
      status: "PENDING",
      requestedAt: new Date(),
      scheduledDeletionAt,
      lastReminderSentDate: getTodayIST(), // Day-0 email counts as today's notice
      remindersSentCount: 1,
    });

    await requestDoc.save();

    // Send confirmation email to user
    try {
      await sendMailThroughBrevo({
        to: activeUser.email,
        subject: "Account Deletion Scheduled (7 Days) — Expense Management System",
        html: deletionRequestedUserEmail({
          userName: activeUser.name || "User",
          scheduledDateText,
          reason: requestDoc.reason,
        }),
      });
    } catch (emailErr) {
      console.error("Failed to send user deletion confirmation email:", emailErr.message);
    }

    // Notify all active Admins & Super Admins
    await notifyAllActiveAdmins({
      action: "REQUESTED",
      userName: activeUser.name || "User",
      userEmail: activeUser.email,
      scheduledDateText,
      reason: requestDoc.reason,
    });

    return res.status(201).json({
      status: "success",
      message: `Account deletion scheduled for ${scheduledDateText}. You can cancel anytime before then.`,
      deletionRequest: requestDoc,
    });
  } catch (error) {
    console.error("requestAccountDeletion error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to submit account deletion request.",
    });
  }
};

// DELETE /api/v1/users/cancel-account-deletion
const cancelAccountDeletion = async (req, res) => {
  try {
    const expenseAppUserId = req.user.expenseAppUserId;
    const pending = await AccountDeletionRequestModel.findOne({
      expenseAppUserId,
      status: "PENDING",
    });

    if (!pending) {
      return res.status(404).json({
        status: "failed",
        message: "No pending account deletion request found.",
      });
    }

    pending.status = "CANCELLED";
    pending.cancelledAt = new Date();
    await pending.save();

    try {
      await sendMailThroughBrevo({
        to: pending.userEmail,
        subject: "Account Deletion Cancelled — Expense Management System",
        html: deletionCancelledEmail({ userName: pending.userName }),
      });
    } catch (emailErr) {
      console.error("Failed to send deletion cancelled email:", emailErr.message);
    }

    await notifyAllActiveAdmins({
      action: "CANCELLED",
      userName: pending.userName,
      userEmail: pending.userEmail,
    });

    return res.status(200).json({
      status: "success",
      message: "Account deletion request cancelled. Your account is safe!",
    });
  } catch (error) {
    console.error("cancelAccountDeletion error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to cancel account deletion request.",
    });
  }
};

module.exports = {
  getAccountDeletionStatus,
  requestAccountDeletion,
  cancelAccountDeletion,
};
