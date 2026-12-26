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
  sendOTPForMobileVerification,
  verifyMobileNumberThroughOTP,
  updateUserProfile,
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

// OTP Verification through mobile number
router.post("/send-phone-otp", sendOTPForMobileVerification);
// verify OTP
router.post("/verify-phone-otp", verifyMobileNumberThroughOTP);

// Protected routes
// All routes after this middleware will be protected
// Like: Access to dashboard, update user profile, change password etc
// POST : CHANGE USER PROFILE
router.post("/update-user-profile", checkUserAuth, updateUserProfile);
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

// Account Deletion Scheduling (7-day grace period with daily reminders)
router.get("/account-deletion-status", checkUserAuth, getAccountDeletionStatus);
router.post("/request-account-deletion", checkUserAuth, requestAccountDeletion);
router.delete("/cancel-account-deletion", checkUserAuth, cancelAccountDeletion);

// Export the router
module.exports = router;
