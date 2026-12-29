const express = require("express");
const {
  registerController,
  sendUserPasswordResetEmail,
  resetUserPasswordThroughForgotPassword,
  loggedUser,
  changePassword,
  verifyEmail,
  sendEmailForOTPVerification,
  verifyEmailThroughOTP,
  getPhoneOtpConfigHandler,
  sendOTPForMobileVerification,
  verifyMobileNumberThroughOTP,
  updateUserProfile,
  updateUpiId,
  updateCurrencyPreferences,
  loginControllerThroughEmail,
  sendPhoneOTPForProfileUpdate,
  verifyPhoneOTPAndUpdateProfile,
  sendSecondaryEmailOTP,
  verifySecondaryEmailOTP,
  removeSecondaryEmail,
  refreshTokenController,
} = require("../controllers/userController");

const checkUserAuth = require("../middleware/userAuth");
const {
  getAccountDeletionStatus,
  requestAccountDeletion,
  cancelAccountDeletion,
} = require("../controllers/accountDeletionController");
const {
  handleUnsubscribeByToken,
  getEmailPreferences,
  updateEmailPreferences,
} = require("../controllers/announcementController");

//router object
const router = express.Router();

// Public routes
// POST : REGISTER USER
router.post("/register", registerController);
// POST: Verify email
router.post("/verify-email/:expenseAppUserId/:token", verifyEmail);
// POST : LOGIN USER
router.post("/login", loginControllerThroughEmail);
// POST : Refresh Access Token
router.post("/refresh-token", refreshTokenController);
// POST : Send reset password email
router.post("/send-reset-password-email", sendUserPasswordResetEmail);
// Reset password through forgot password email
router.post(
  "/reset-password/:expenseAppUserId/:token",
  resetUserPasswordThroughForgotPassword
);

// OTP Verification through email
router.post("/send-email-otp", sendEmailForOTPVerification);
// verify OTP
router.post("/verify-email-otp/:expenseAppUserId", verifyEmailThroughOTP);

// OTP Verification through mobile number (public channel config + dual-provider WhatsApp/Fast2SMS)
router.get("/phone-otp-config", getPhoneOtpConfigHandler);
router.post("/send-phone-otp", sendOTPForMobileVerification);
// verify OTP
router.post("/verify-phone-otp", verifyMobileNumberThroughOTP);

// Protected routes
// All routes after this middleware will be protected
// Like: Access to dashboard, update user profile, change password etc
// POST : CHANGE USER PROFILE
router.post("/update-user-profile", checkUserAuth, updateUserProfile);
// PUT : SAVE OR CLEAR OPTIONAL UPI ID (for Group Expense UPI QR settlements)
router.put("/upi-id", checkUserAuth, updateUpiId);
// PUT : SAVE DISPLAY CURRENCY & INDIAN/INTERNATIONAL NUMBERING PREFERENCES
router.put("/currency-preferences", checkUserAuth, updateCurrencyPreferences);
// POST : CHANGE PASSWORD
router.post("/change-password", checkUserAuth, changePassword);
// GET : LOGGED USER / USER PROFILE
router.get("/logged-user", checkUserAuth, loggedUser);
// POST : SEND PHONE OTP FOR PROFILE UPDATE
router.post("/send-phone-otp-profile", checkUserAuth, sendPhoneOTPForProfileUpdate);
// POST : VERIFY PHONE OTP AND UPDATE PROFILE
router.post("/verify-phone-otp-profile", checkUserAuth, verifyPhoneOTPAndUpdateProfile);
// POST : SEND SECONDARY EMAIL OTP
router.post("/send-secondary-email-otp", checkUserAuth, sendSecondaryEmailOTP);
// POST : VERIFY SECONDARY EMAIL OTP
router.post("/verify-secondary-email-otp", checkUserAuth, verifySecondaryEmailOTP);
// POST : REMOVE SECONDARY EMAIL
router.post("/remove-secondary-email", checkUserAuth, removeSecondaryEmail);

// Public 1-click unsubscribe for product update announcements
router.get("/email-unsubscribe", handleUnsubscribeByToken);
router.post("/email-unsubscribe", handleUnsubscribeByToken);

// Account Deletion Scheduling (7-day grace period with daily reminders)
router.get("/account-deletion-status", checkUserAuth, getAccountDeletionStatus);
router.post("/request-account-deletion", checkUserAuth, requestAccountDeletion);
router.delete("/cancel-account-deletion", checkUserAuth, cancelAccountDeletion);

// Email Preferences (Product Updates opt-in / opt-out)
router.get("/email-preferences", checkUserAuth, getEmailPreferences);
router.post("/email-preferences", checkUserAuth, updateEmailPreferences);

// Export the router
module.exports = router;
