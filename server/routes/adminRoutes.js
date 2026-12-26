const express = require("express");
const {
  requestAdminAccess,
  adminLogin,
  getDashboardData,
  getAdminProfile,
  updateAdminPhone,
  sendOTPForAdminPhoneVerification,
  verifyAdminPhoneOTP,
  getAdminRequests,
  approveAdminRequest,
  rejectAdminRequest,
  getContactMessages,
  deleteContactMessage,
  requestSelfDeactivation,
  cancelSelfDeactivationRequest,
  superAdminDeactivateAdmin,
  superAdminReactivateAdmin,
  approveDeactivationRequest,
  rejectDeactivationRequest,
  getDeletionRequests,
} = require("../controllers/adminController");

const checkAdminAuth = require("../middleware/adminAuth");
const { checkSuperAdmin } = require("../middleware/adminAuth");

//router object
const router = express.Router();

// Public admin routes
router.post("/request-access", requestAdminAccess);
router.post("/login", adminLogin);

// Protected admin routes (require valid admin JWT)
router.use(checkAdminAuth);

router.post("/dashboard", getDashboardData);
router.post("/profile", getAdminProfile);
router.put("/update-phone", updateAdminPhone);
router.post("/send-phone-otp", sendOTPForAdminPhoneVerification);
router.post("/verify-phone-otp", verifyAdminPhoneOTP);

// Admin self-deactivation request (routed to Super Admin for approval)
router.post("/deactivation-request", requestSelfDeactivation);
router.delete("/deactivation-request", cancelSelfDeactivationRequest);

// Read-only views accessible to all active admins
router.get("/requests", getAdminRequests);
router.get("/contact-messages", getContactMessages);
router.delete("/contact-messages/:messageId", deleteContactMessage);

// SUPER ADMIN ONLY lifecycle controls & user deletion requests visibility
router.get("/deletion-requests", checkSuperAdmin, getDeletionRequests);
router.post("/requests/:adminId/approve", checkSuperAdmin, approveAdminRequest);
router.delete("/requests/:adminId/reject", checkSuperAdmin, rejectAdminRequest);
router.put("/admins/:adminId/deactivate", checkSuperAdmin, superAdminDeactivateAdmin);
router.put("/admins/:adminId/reactivate", checkSuperAdmin, superAdminReactivateAdmin);
router.post("/deactivation-requests/:adminId/approve", checkSuperAdmin, approveDeactivationRequest);
router.post("/deactivation-requests/:adminId/reject", checkSuperAdmin, rejectDeactivationRequest);

module.exports = router;
