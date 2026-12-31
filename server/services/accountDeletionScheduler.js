const cron = require("node-cron");
const mongoose = require("mongoose");
const moment = require("moment");
const AccountDeletionRequestModel = require("../models/accountDeletionRequestModel");
const userModel = require("../models/userModel");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const transectionModel = require("../models/transectionModel");
const budgetModel = require("../models/budgetModel");
const billReminderModel = require("../models/billReminderModel");
const userCategoryModel = require("../models/userCategoryModel");
const financialGoalModel = require("../models/financialGoalModel");
const RecurringRuleModel = require("../models/recurringRuleModel");
const PushSubscriptionModel = require("../models/pushSubscriptionModel");
const AccountModel = require("../models/accountModel");
const DebtModel = require("../models/debtModel");
const InvestmentHoldingModel = require("../models/investmentHoldingModel");
const UserDailyActivityModel = require("../models/userDailyActivityModel");
const AiUsageModel = require("../models/aiUsageModel");
const AiChatSessionModel = require("../models/aiChatSessionModel");
const MerchantRuleModel = require("../models/merchantRuleModel");
const refreshTokenModel = require("../models/refreshTokenModel");
const UserOTPModel = require("../models/userOTPModel");
const UserPhoneNumberModel = require("../models/userPhoneNumberModel");
const UserTokenModel = require("../models/userTokenModel");
const expenseGroupModel = require("../models/expenseGroupModel");
const groupExpenseModel = require("../models/groupExpenseModel");
const settlementModel = require("../models/settlementModel");
const adminModel = require("../models/adminModel");
const sendMailThroughBrevo = require("./brevoEmailService");
const {
  recordSchedulerStart,
  recordSchedulerSuccess,
  recordSchedulerError,
} = require("./schedulerHealthStore");
const {
  deletionDailyReminderEmail,
  deletionCompletedEmail,
  deletionAdminAlertEmail,
} = require("../utils/emailTemplates/accountDeletionEmails");

const getTodayIST = () => {
  // Format YYYY-MM-DD in IST (+05:30)
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
};

const formatISTDate = (date) => {
  return moment(date).utcOffset("+05:30").format("DD MMM YYYY, hh:mm A [IST]");
};

/**
 * Notify all active SUPER ADMINS about a user deletion event.
 * Regular admins do not receive user account deletion emails.
 */
const notifyAllActiveAdmins = async ({
  action,
  userName,
  userEmail,
  scheduledDateText = "",
  reason = "",
}) => {
  const activeSuperAdmins = await adminModel
    .find({ role: "SUPER_ADMIN", isActive: true, isRequestApproved: true })
    .select("name email")
    .lean();

  const subjectMap = {
    REQUESTED: `User Account Deletion Requested — ${userEmail}`,
    CANCELLED: `User Account Deletion Cancelled — ${userEmail}`,
    COMPLETED: `User Account Permanently Deleted — ${userEmail}`,
  };

  for (const admin of activeSuperAdmins) {
    try {
      await sendMailThroughBrevo({
        to: admin.email,
        subject: subjectMap[action] || "User Account Deletion Update",
        html: deletionAdminAlertEmail({
          adminName: admin.name,
          action,
          userName,
          userEmail,
          scheduledDateText,
          reason,
        }),
      });
    } catch (err) {
      console.error(`Failed to notify super admin ${admin.email}:`, err.message);
    }
  }
};

/**
 * Safely deletes all strictly personal user records across 13 collections
 * and anonymizes the user inside shared multi-member expense groups.
 */
const executePermanentUserDeletion = async (expenseAppUserId) => {
  // 1. Handle shared expense groups safely first
  const groups = await expenseGroupModel.find({
    $or: [
      { createdBy: expenseAppUserId },
      { "members.expenseAppUserId": expenseAppUserId },
    ],
  });

  for (const group of groups) {
    const otherActiveMembers = (group.members || []).filter(
      (m) => m.expenseAppUserId !== expenseAppUserId && m.isActive !== false
    );

    if (otherActiveMembers.length === 0) {
      // Solo group: delete group and all associated expenses & settlements
      await groupExpenseModel.deleteMany({ groupId: group.groupId });
      await settlementModel.deleteMany({ groupId: group.groupId });
      await expenseGroupModel.deleteOne({ _id: group._id });
    } else {
      // Shared group: preserve history for remaining members & anonymize deleted user
      let needsNewOwner = group.createdBy === expenseAppUserId;
      group.members = group.members.map((m) => {
        const obj = m.toObject ? m.toObject() : m;
        if (obj.expenseAppUserId === expenseAppUserId) {
          if (obj.role === "Owner") needsNewOwner = true;
          return {
            ...obj,
            name: "Deleted User",
            email: "deleted@removed.local",
            isActive: false,
          };
        }
        return obj;
      });

      if (needsNewOwner) {
        const remainingActive = group.members
          .filter((m) => m.expenseAppUserId !== expenseAppUserId && m.isActive !== false)
          .sort((a, b) => new Date(a.joinedAt || 0) - new Date(b.joinedAt || 0));
        const nextOwner = remainingActive[0];
        if (nextOwner) {
          nextOwner.role = "Owner";
          group.createdBy = nextOwner.expenseAppUserId;
        }
      }
      await group.save();

      // Anonymize references inside group expenses & settlements
      await groupExpenseModel.updateMany(
        { groupId: group.groupId, "paidBy.expenseAppUserId": expenseAppUserId },
        { $set: { "paidBy.name": "Deleted User", "paidBy.email": "deleted@removed.local" } }
      );
      await groupExpenseModel.updateMany(
        { groupId: group.groupId, "splits.expenseAppUserId": expenseAppUserId },
        {
          $set: {
            "splits.$[elem].name": "Deleted User",
            "splits.$[elem].email": "deleted@removed.local",
          },
        },
        { arrayFilters: [{ "elem.expenseAppUserId": expenseAppUserId }] }
      );
      await settlementModel.updateMany(
        { groupId: group.groupId, "fromUser.expenseAppUserId": expenseAppUserId },
        { $set: { "fromUser.name": "Deleted User", "fromUser.email": "deleted@removed.local" } }
      );
      await settlementModel.updateMany(
        { groupId: group.groupId, "toUser.expenseAppUserId": expenseAppUserId },
        { $set: { "toUser.name": "Deleted User", "toUser.email": "deleted@removed.local" } }
      );
    }
  }

  // 2. Hard delete all strictly personal collections
  await Promise.all([
    transectionModel.deleteMany({ expenseAppUserId }),
    budgetModel.deleteMany({ expenseAppUserId }),
    billReminderModel.deleteMany({ expenseAppUserId }),
    userCategoryModel.deleteMany({ expenseAppUserId }),
    financialGoalModel.deleteMany({ expenseAppUserId }),
    RecurringRuleModel.deleteMany({ expenseAppUserId }),
    PushSubscriptionModel.deleteMany({ expenseAppUserId }),
    UserDailyActivityModel.deleteMany({ expenseAppUserId }),
    AiUsageModel.deleteMany({ expenseAppUserId }),
    AiChatSessionModel.deleteMany({ expenseAppUserId }),
    MerchantRuleModel.deleteMany({ expenseAppUserId }),
    AccountModel.deleteMany({ expenseAppUserId }),
    DebtModel.deleteMany({ expenseAppUserId }),
    InvestmentHoldingModel.deleteMany({ expenseAppUserId }),
    refreshTokenModel.deleteMany({ expenseAppUserId }),
    UserOTPModel.deleteMany({ expenseAppUserId }),
    UserPhoneNumberModel.deleteMany({ expenseAppUserId }),
    UserTokenModel.deleteMany({ expenseAppUserId }),
    userModel.deleteOne({ expenseAppUserId }),
    GoogleAuthUserModel.deleteOne({ expenseAppUserId }),
  ]);
};

/**
 * Daily cron sweep:
 * 1) Executes any PENDING deletions whose scheduledDeletionAt <= now
 * 2) Sends daily countdown reminder emails (at most once per calendar day IST)
 */
const processAccountDeletionsAndReminders = async () => {
  const startedAt = recordSchedulerStart("accountDeletionScheduler");
  try {
    if (mongoose.connection.readyState !== 1) {
      console.warn(
        `Skipping account deletion sweep: MongoDB not connected (readyState=${mongoose.connection.readyState})`
      );
      return;
    }

    const now = new Date();
    const todayIST = getTodayIST();
    const pendingRequests = await AccountDeletionRequestModel.find({
      status: "PENDING",
    });

    for (const reqDoc of pendingRequests) {
      try {
        if (new Date(reqDoc.scheduledDeletionAt) <= now) {
          // Execute permanent deletion
          await executePermanentUserDeletion(reqDoc.expenseAppUserId);

          reqDoc.status = "COMPLETED";
          reqDoc.completedAt = new Date();
          await reqDoc.save();

          try {
            await sendMailThroughBrevo({
              to: reqDoc.userEmail,
              subject: "Your ExpensePro Account Has Been Permanently Deleted",
              html: deletionCompletedEmail({ userName: reqDoc.userName }),
            });
          } catch (e) {
            console.error("Failed to send deletion completed email:", e.message);
          }

          await notifyAllActiveAdmins({
            action: "COMPLETED",
            userName: reqDoc.userName,
            userEmail: reqDoc.userEmail,
            scheduledDateText: formatISTDate(reqDoc.scheduledDeletionAt),
            reason: reqDoc.reason,
          });
        } else if (reqDoc.lastReminderSentDate !== todayIST) {
          // Send daily countdown reminder
          const msRemaining = new Date(reqDoc.scheduledDeletionAt).getTime() - now.getTime();
          const daysRemaining = Math.max(1, Math.ceil(msRemaining / (24 * 60 * 60 * 1000)));
          const scheduledDateText = formatISTDate(reqDoc.scheduledDeletionAt);

          await sendMailThroughBrevo({
            to: reqDoc.userEmail,
            subject: `Reminder: Your Account Will Be Deleted in ${daysRemaining} Day${daysRemaining === 1 ? "" : "s"}`,
            html: deletionDailyReminderEmail({
              userName: reqDoc.userName,
              daysRemaining,
              scheduledDateText,
            }),
          });

          reqDoc.lastReminderSentDate = todayIST;
          reqDoc.remindersSentCount = (reqDoc.remindersSentCount || 0) + 1;
          await reqDoc.save();
        }
      } catch (itemErr) {
        console.error(
          `Error processing account deletion request ${reqDoc.requestId}:`,
          itemErr.message
        );
      }
    }
    recordSchedulerSuccess("accountDeletionScheduler", startedAt, { completed: true });
  } catch (err) {
    console.error("Account deletion scheduler error:", err.message);
    recordSchedulerError("accountDeletionScheduler", startedAt, err);
  }
};

const initializeAccountDeletionScheduler = () => {
  // Runs daily at 09:00 AM IST
  cron.schedule(
    "0 9 * * *",
    () => {
      processAccountDeletionsAndReminders();
    },
    { timezone: "Asia/Kolkata" }
  );
  console.log("Account deletion scheduler initialized - running daily at 09:00 AM IST");
};

module.exports = {
  initializeAccountDeletionScheduler,
  processAccountDeletionsAndReminders,
  executePermanentUserDeletion,
  notifyAllActiveAdmins,
  formatISTDate,
  getTodayIST,
};
