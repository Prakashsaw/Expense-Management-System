const cron = require("node-cron");
const mongoose = require("mongoose");
const billReminderModel = require("../models/billReminderModel");
const userModel = require("../models/userModel");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const sendMailThroughBrevo = require("./brevoEmailService");
const { sendPushToUser } = require("./webPushService");
const {
  recordSchedulerStart,
  recordSchedulerSuccess,
  recordSchedulerError,
} = require("./schedulerHealthStore");
const billReminderEmail = require("../utils/emailTemplates/billReminderEmail");
const moment = require("moment");

/**
 * Check and send bill reminders
 * This function checks for bills that need reminders and sends emails
 */
const checkAndSendReminders = async () => {
  const startedAt = recordSchedulerStart("billReminderScheduler");
  try {
    if (mongoose.connection.readyState !== 1) {
      console.warn(
        `Skipping bill reminder check: MongoDB not connected (readyState=${mongoose.connection.readyState})`
      );
      recordSchedulerSuccess("billReminderScheduler", startedAt, { skipped: true });
      return;
    }

    console.log("Checking for bill reminders...", new Date().toISOString());

    const today = moment().startOf("day");
    const tomorrow = moment().add(1, "day").startOf("day");
    const nextWeek = moment().add(7, "days").startOf("day");

    // Find all unpaid, active bills that are due soon
    const billsToCheck = await billReminderModel.find({
      isPaid: false,
      isActive: true,
      dueDate: {
        $gte: today.toDate(),
        $lte: nextWeek.toDate(),
      },
    });

    console.log(`Found ${billsToCheck.length} bills to check for reminders`);

    for (const bill of billsToCheck) {
      try {
        const dueDate = moment(bill.dueDate).startOf("day");
        const daysUntilDue = dueDate.diff(today, "days");

        // Get user email from both standard and Google OAuth user collections
        const user =
          (await userModel.findOne({
            expenseAppUserId: bill.expenseAppUserId,
          })) ||
          (await GoogleAuthUserModel.findOne({
            expenseAppUserId: bill.expenseAppUserId,
          }));

        if (!user || !user.email) {
          console.log(`User not found or no email for bill ${bill.reminderId}`);
          continue;
        }

        let shouldSend = false;
        let reminderType = null;

        // Check if we need to send a 7-day reminder
        if (daysUntilDue === 7 && !bill.reminderSent["7d"]) {
          shouldSend = true;
          reminderType = "7d";
        }
        // Check if we need to send a 1-day reminder
        else if (daysUntilDue === 1 && !bill.reminderSent["1d"]) {
          shouldSend = true;
          reminderType = "1d";
        }
        // Check if we need to send a 24-hour (same day) reminder
        else if (daysUntilDue === 0 && !bill.reminderSent["24h"]) {
          shouldSend = true;
          reminderType = "24h";
        }

        if (shouldSend && reminderType) {
          const dueLabel =
            daysUntilDue === 0
              ? "due today"
              : daysUntilDue === 1
              ? "due tomorrow"
              : `due in ${daysUntilDue} days`;
          let deliveredAny = false;

          try {
            // Send email reminder
            await sendMailThroughBrevo({
              to: user.email,
              subject: `Bill Reminder: ${bill.billName} - Due ${dueDate.format("MMM DD, YYYY")}`,
              html: billReminderEmail(user, bill, daysUntilDue.toString(), process.env.EMAIL_FROM),
            });
            deliveredAny = true;
          } catch (emailError) {
            console.error(
              `Failed to send reminder email for bill ${bill.reminderId}:`,
              emailError
            );
          }

          try {
            // Send Web Push reminder (non-blocking independent channel)
            const pushRes = await sendPushToUser(
              bill.expenseAppUserId,
              {
                title: `Bill ${dueLabel}: ${bill.billName}`,
                body: `₹${Math.round(Number(bill.amount) || 0).toLocaleString("en-IN")} is ${dueLabel} (${dueDate.format("DD MMM")}).`,
                url: "/user/bills",
                tag: `bill-${bill.reminderId}-${reminderType}`,
                requireInteraction: daysUntilDue <= 1,
              },
              { category: "billReminders" }
            );
            if (pushRes.sent > 0) deliveredAny = true;
          } catch (pushError) {
            console.error(
              `Failed to send push reminder for bill ${bill.reminderId}:`,
              pushError.message
            );
          }

          if (deliveredAny) {
            // Update reminder sent flag
            bill.reminderSent[reminderType] = true;
            await bill.save();

            console.log(
              `Reminder sent for bill ${bill.billName} (${bill.reminderId}) - ${reminderType} reminder`
            );
          }
        }
      } catch (error) {
        console.error(`Error processing bill ${bill.reminderId}:`, error);
      }
    }

    console.log("Bill reminder check completed");
    recordSchedulerSuccess("billReminderScheduler", startedAt, {
      checkedBills: billsToCheck.length,
    });
  } catch (error) {
    console.error("Error in bill reminder scheduler:", error);
    recordSchedulerError("billReminderScheduler", startedAt, error);
  }
};

/**
 * Initialize the bill reminder scheduler
 * Runs every hour to check for bills that need reminders
 */
const initializeBillReminderScheduler = () => {
  // Run every hour at minute 0 (e.g., 1:00, 2:00, 3:00, etc.)
  cron.schedule("0 * * * *", () => {
    checkAndSendReminders();
  });

  // Also run immediately on server start (optional, for testing)
  // checkAndSendReminders();

  console.log("Bill reminder scheduler initialized - running every hour");
};

module.exports = {
  checkAndSendReminders,
  initializeBillReminderScheduler,
};
