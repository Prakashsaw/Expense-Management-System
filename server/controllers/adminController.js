const adminModel = require("../models/adminModel");
const userModel = require("../models/userModel");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const transectionModel = require("../models/transectionModel");
const AdminPhoneNumberModel = require("../models/adminPhoneNumberModel");
const ContactUsMessageModel = require("../models/contactUsMessageModel");
const AccountDeletionRequestModel = require("../models/accountDeletionRequestModel");
const validator = require("validator");
const { customAlphabet } = require("nanoid");
const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const adminKeyEmail = require("../utils/emailTemplates/adminKeyEmail");
const adminRequestRejectedEmail = require("../utils/emailTemplates/adminRequestRejectedEmail");
const adminDeactivationRequestedEmail = require("../utils/emailTemplates/adminDeactivationRequestedEmail");
const adminAccountDeactivatedEmail = require("../utils/emailTemplates/adminAccountDeactivatedEmail");
const adminDeactivationRejectedEmail = require("../utils/emailTemplates/adminDeactivationRejectedEmail");
const adminAccountReactivatedEmail = require("../utils/emailTemplates/adminAccountReactivatedEmail");
const contactReplyEmail = require("../utils/emailTemplates/contactReplyEmail");
const sendMailThroughBrevo = require("../services/brevoEmailService");
const axios = require("axios");
const jwt = require("jsonwebtoken");
const { parsePhoneInput } = require("../utils/phoneUtils");
const { revokeAllAdminRefreshTokens } = require("../utils/adminTokenUtils");
const { logAdminAction } = require("../services/auditLogService");
const {
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_MAX_VERIFY_ATTEMPTS,
  generatePhoneOtp,
  hashPhoneOtp,
  verifyHashedPhoneOtp,
  sendPhoneOtp,
} = require("../utils/otpDeliveryService");
const {
  timingSafeStringEqual,
  recordFailedAttemptAndMaybeLock,
  createLoginChallenge,
} = require("./adminTwoFactorController");

// Request Admin Access
const requestAdminAccess = async (req, res) => {
  try {
    const { name, email, phone, phoneCountryCode } = req.body;
    const parsedAdminPhone = parsePhoneInput(phone, phoneCountryCode || "+91");
    if (!parsedAdminPhone.isEmpty && !parsedAdminPhone.isValid) {
      return res.status(400).json({
        status: "failed",
        message: parsedAdminPhone.errorMessage || "Please enter a valid mobile number.",
      });
    }
    const savedAdminPhone = parsedAdminPhone.isEmpty ? "Not Provided" : parsedAdminPhone.fullNumber;

    // Validate required fields
    if (!name || !email) {
      return res.status(400).json({
        status: "failed",
        message: "Name and email are required!",
      });
    }

    // Validate email format
    if (!validator.isEmail(email)) {
      return res.status(400).json({
        status: "failed",
        message: "Please provide a valid email address!",
      });
    }

    // Check if admin already exists
    const existingAdmin = await adminModel.findOne({ email: email.toLowerCase().trim() });
    if (existingAdmin) {
      return res.status(400).json({
        status: "failed",
        message: "Admin access request already exists for this email. Please wait for approval or contact support if you already have an admin key.",
      });
    }

    const emailLower = email.toLowerCase().trim();

    // Generate unique adminId for all requests
    let adminId;
    let isAdminIdUnique = false;
    let adminIdAttempts = 0;
    const maxAdminIdAttempts = 10;

    while (!isAdminIdUnique && adminIdAttempts < maxAdminIdAttempts) {
      const nanoid = customAlphabet(alphabet, 10);
      adminId = nanoid();
      const existingAdminId = await adminModel.findOne({ adminId });
      if (!existingAdminId) {
        isAdminIdUnique = true;
      }
      adminIdAttempts++;
    }

    if (!isAdminIdUnique) {
      return res.status(500).json({
        status: "failed",
        message: "Failed to generate unique admin ID. Please try again.",
      });
    }

    // All new admin access requests go through Super Admin approval (no ALLOWED_ADMIN_EMAILS bypass)
    const newAdmin = new adminModel({
      adminId: adminId,
      email: emailLower,
      name: name.trim(),
      phone: savedAdminPhone,
      phoneCountryCode: parsedAdminPhone.countryCode || "+91",
      role: "ADMIN",
      isRequestApproved: false,
      // adminKey is omitted until a Super Admin approves the request
    });

    await newAdmin.save();

    return res.status(200).json({
      status: "success",
      message:
        "Your admin access request has been submitted for Super Admin review. You will receive an email once it is approved or rejected.",
    });
  } catch (error) {
    console.error("Request admin access error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to process admin access request.",
      error: error.message,
    });
  }
};

// Admin Login
const adminLogin = async (req, res) => {
  try {
    const { email, adminKey } = req.body;

    // Validate required fields
    if (!email || !adminKey) {
      return res.status(400).json({
        status: "failed",
        message: "Email and admin key are required!",
      });
    }

    // Validate email format
    if (!validator.isEmail(email)) {
      return res.status(400).json({
        status: "failed",
        message: "Please provide a valid email address!",
      });
    }

    // Validate admin key format (16 uppercase alphanumeric characters)
    if (!/^[A-Z0-9]{16}$/.test(adminKey)) {
      return res.status(400).json({
        status: "failed",
        message: "Admin key must be exactly 16 uppercase alphanumeric characters!",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Find admin by email first so we can enforce lockout tracking accurately
    const admin = await adminModel.findOne({ email: normalizedEmail });

    if (!admin || !admin.isRequestApproved) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid email or admin key, or your request has not been approved yet!",
      });
    }

    // Check temporary brute-force lockout
    if (admin.lockUntil && new Date(admin.lockUntil).getTime() > Date.now()) {
      const minsLeft = Math.ceil((new Date(admin.lockUntil).getTime() - Date.now()) / 60000);
      return res.status(429).json({
        status: "failed",
        message: `Account temporarily locked due to too many failed attempts. Try again in ${minsLeft} minute${minsLeft === 1 ? "" : "s"}.`,
      });
    }

    // Constant-time comparison of the 16-char admin key
    if (!timingSafeStringEqual(adminKey, admin.adminKey || "")) {
      const ipAddress =
        (typeof req.headers["x-forwarded-for"] === "string"
          ? req.headers["x-forwarded-for"].split(",")[0].trim()
          : null) ||
        req.ip ||
        "Unknown";
      const lockInfo = await recordFailedAttemptAndMaybeLock(admin, ipAddress);
      await logAdminAction({
        req,
        actor: {
          adminId: admin.adminId,
          name: admin.name,
          email: admin.email,
          role: admin.role || "ADMIN",
        },
        action: "ADMIN_LOGIN_FAILED",
        targetType: "admin",
        targetId: admin.adminId,
        targetLabel: admin.email,
        metadata: { locked: lockInfo.locked, reason: "INVALID_KEY" },
        status: "FAILURE",
      });
      return res.status(lockInfo.locked ? 429 : 401).json({
        status: "failed",
        message: lockInfo.locked
          ? `Too many failed login attempts. Your account is locked for ${lockInfo.lockMinutes} minutes.`
          : "Invalid email or admin key, or your request has not been approved yet!",
      });
    }

    // Check if account is deactivated
    if (!admin.isActive) {
      return res.status(403).json({
        status: "failed",
        message: "Your account is deactivated. Please mail us with your registered email id to activate your admin account and get a new security key.",
      });
    }

    // Promote matching SUPER_ADMIN_EMAILS automatically on login as well
    const superEmails = (process.env.SUPER_ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (superEmails.includes(admin.email.toLowerCase()) && admin.role !== "SUPER_ADMIN") {
      admin.role = "SUPER_ADMIN";
    }

    // Step 1 passed — reset failed counter and issue Step 2 2FA challenge (NO session JWT yet!)
    admin.failedLoginAttempts = 0;
    admin.lockUntil = null;
    await admin.save();

    const challengePayload = await createLoginChallenge({ admin, req });
    return res.status(200).json(challengePayload);
  } catch (error) {
    console.error("Admin login error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to process admin login.",
      error: error.message,
    });
  }
};

// Get Dashboard Data
const getDashboardData = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;

    if (!adminId) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin session!",
      });
    }

    // Verify admin
    const admin = await adminModel.findOne({
      adminId: adminId,
      isActive: true,
      isRequestApproved: true, // Only allow approved admins to access dashboard
    });

    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid or inactive admin ID, or your request has not been approved yet!",
      });
    }

    // Get all users from both email registration and Google auth
    const emailUsers = await userModel.find({}).sort({ createdAt: -1 });
    const googleUsers = await GoogleAuthUserModel.find({}).sort({ createdAt: -1 });

    // Get all transactions
    const transactions = await transectionModel.find({});

    // Aggregate transaction data per user
    const userTransactionMap = {};
    let totalIncome = 0;
    let totalExpense = 0;
    transactions.forEach((transaction) => {
      const userId = transaction.expenseAppUserId;
      if (!userTransactionMap[userId]) {
        userTransactionMap[userId] = {
          totalIncome: 0,
          totalExpense: 0,
          totalTurnover: 0,
          transactionCount: 0,
        };
      }
      const amt = Number(transaction.amount) || 0;
      if (transaction.type === "Income" || transaction.type === "income") {
        userTransactionMap[userId].totalIncome += amt;
        totalIncome += amt;
      } else if (transaction.type === "Expense" || transaction.type === "expense") {
        userTransactionMap[userId].totalExpense += amt;
        totalExpense += amt;
      }
      userTransactionMap[userId].totalTurnover += amt;
      userTransactionMap[userId].transactionCount += 1;
    });

    // Format email users with transaction data
    const emailUsersWithData = emailUsers.map((user) => {
      const transactionData = userTransactionMap[user.expenseAppUserId] || {
        totalIncome: 0,
        totalExpense: 0,
        totalTurnover: 0,
        transactionCount: 0,
      };

      return {
        userId: user.expenseAppUserId,
        email: user.email,
        phone: user.phoneNumber !== "Not Provided" ? user.phoneNumber : null,
        phoneCountryCode: user.phoneCountryCode || "+91",
        isVerified: user.isVerified,
        createdDate: user.createdAt,
        totalTurnover: transactionData.totalTurnover,
        totalIncome: transactionData.totalIncome,
        totalExpense: transactionData.totalExpense,
        transactionCount: transactionData.transactionCount,
        registeredWith: "EMAIL",
        // Additional user details
        name: user.name,
        address: user.address !== "Not Provided" ? user.address : null,
        favoriteSport: user.favouriteSport !== "Not Provided" ? user.favouriteSport : null,
        gender: user.gender !== "Not Provided" ? user.gender : null,
      };
    });

    // Format Google users with transaction data
    const googleUsersWithData = googleUsers.map((user) => {
      const transactionData = userTransactionMap[user.expenseAppUserId] || {
        totalIncome: 0,
        totalExpense: 0,
        totalTurnover: 0,
        transactionCount: 0,
      };

      return {
        userId: user.expenseAppUserId,
        email: user.email,
        phone: user.phoneNumber !== "Not Provided" ? user.phoneNumber : null,
        phoneCountryCode: user.phoneCountryCode || "+91",
        isVerified: user.isVerified,
        createdDate: user.createdAt,
        totalTurnover: transactionData.totalTurnover,
        totalIncome: transactionData.totalIncome,
        totalExpense: transactionData.totalExpense,
        transactionCount: transactionData.transactionCount,
        registeredWith: "GOOGLE",
        // Additional user details
        name: user.name,
        address: user.address !== "Not Provided" ? user.address : null,
        favoriteSport: user.favouriteSport !== "Not Provided" ? user.favouriteSport : null,
        gender: user.gender !== "Not Provided" ? user.gender : null,
      };
    });

    // Combine both user types and sort by created date
    const usersWithData = [...emailUsersWithData, ...googleUsersWithData].sort(
      (a, b) => new Date(b.createdDate) - new Date(a.createdDate)
    );

    // Calculate summary statistics
    const totalUsers = usersWithData.length;
    const totalTurnover = usersWithData.reduce((sum, user) => sum + user.totalTurnover, 0);
    const verifiedUsers = usersWithData.filter((u) => u.isVerified).length;
    const unverifiedUsers = totalUsers - verifiedUsers;
    const emailUsersCount = emailUsersWithData.length;
    const googleUsersCount = googleUsersWithData.length;
    const pendingAdminRequests = await adminModel.countDocuments({
      isRequestApproved: false,
      isActive: true,
    });
    const pendingDeactivationRequests = await adminModel.countDocuments({
      isRequestApproved: true,
      isActive: true,
      "deactivationRequest.isPending": true,
    });
    const pendingDeletionRequests =
      (req.admin?.role || "ADMIN") === "SUPER_ADMIN"
        ? await AccountDeletionRequestModel.countDocuments({ status: "PENDING" })
        : 0;
    const contactMessageCount = await ContactUsMessageModel.countDocuments({});

    return res.status(200).json({
      status: "success",
      message: "Dashboard data fetched successfully!",
      data: {
        summary: {
          totalUsers,
          totalTurnover,
          totalIncome,
          totalExpense,
          transactionCount: transactions.length,
          verifiedUsers,
          unverifiedUsers,
          emailUsers: emailUsersCount,
          googleUsers: googleUsersCount,
          pendingAdminRequests,
          pendingDeactivationRequests,
          pendingDeletionRequests,
          contactMessageCount,
        },
        users: usersWithData,
      },
    });
  } catch (error) {
    console.error("Get dashboard data error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch dashboard data.",
      error: error.message,
    });
  }
};

// Get Admin Profile
const getAdminProfile = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;

    if (!adminId) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin session!",
      });
    }

    // Find admin by ID
    const admin = await adminModel.findOne({
      adminId: adminId,
      isActive: true,
    });

    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid or inactive admin key!",
      });
    }

    // Return admin profile data (excluding sensitive info like adminKey)
    return res.status(200).json({
      status: "success",
      message: "Admin profile fetched successfully!",
      admin: {
        adminId: admin.adminId,
        email: admin.email,
        name: admin.name,
        role: admin.role || "ADMIN",
        deactivationRequest: admin.deactivationRequest || { isPending: false },
        phone: admin.phone,
        phoneCountryCode: admin.phoneCountryCode || "+91",
        isPhoneVerified: admin.isPhoneVerified || false,
        isRequestApproved: admin.isRequestApproved,
        isActive: admin.isActive,
        totpEnabled: Boolean(admin.totpEnabled),
        totpEnabledAt: admin.totpEnabledAt || null,
        backupCodesRemaining: Array.isArray(admin.backupCodes)
          ? admin.backupCodes.filter((c) => c && !c.used).length
          : 0,
        createdAt: admin.createdAt,
        lastLogin: admin.lastLogin,
      },
    });
  } catch (error) {
    console.error("Get admin profile error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch admin profile.",
      error: error.message,
    });
  }
};

// Update Admin / Super Admin Name
const updateAdminName = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin session!",
      });
    }

    const rawName = (req.body?.name || "").toString().replace(/\s+/g, " ").trim();

    if (!rawName || rawName.length <= 3) {
      return res.status(400).json({
        status: "failed",
        message: "Name must be greater than 3 characters long.",
      });
    }

    if (rawName.length > 60) {
      return res.status(400).json({
        status: "failed",
        message: "Name cannot exceed 60 characters.",
      });
    }

    const validNameRegex = /^[A-Za-z][A-Za-z\s.'-]*$/;
    if (!validNameRegex.test(rawName)) {
      return res.status(400).json({
        status: "failed",
        message: "Name can contain only letters, spaces, dots, apostrophes, and hyphens.",
      });
    }

    const admin = await adminModel.findOne({
      adminId,
      isActive: true,
    });

    if (!admin) {
      return res.status(404).json({
        status: "failed",
        message: "Invalid or inactive admin account.",
      });
    }

    admin.name = rawName;
    await admin.save();

    return res.status(200).json({
      status: "success",
      message: "Name updated successfully!",
      admin: {
        adminId: admin.adminId,
        email: admin.email,
        name: admin.name,
        role: admin.role || "ADMIN",
        deactivationRequest: admin.deactivationRequest || { isPending: false },
        phone: admin.phone,
        phoneCountryCode: admin.phoneCountryCode || "+91",
        isPhoneVerified: admin.isPhoneVerified || false,
        isRequestApproved: admin.isRequestApproved,
        isActive: admin.isActive,
        totpEnabled: Boolean(admin.totpEnabled),
        totpEnabledAt: admin.totpEnabledAt || null,
        backupCodesRemaining: Array.isArray(admin.backupCodes)
          ? admin.backupCodes.filter((c) => c && !c.used).length
          : 0,
        createdAt: admin.createdAt,
        lastLogin: admin.lastLogin,
      },
    });
  } catch (error) {
    console.error("updateAdminName error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update name.",
    });
  }
};

// Update Admin Phone Number
const updateAdminPhone = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;
    const { phone, phoneCountryCode } = req.body;

    if (!adminId) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin session!",
      });
    }

    // Validate phone number with per-country digit rules (optional)
    const parsedPhone = parsePhoneInput(phone, phoneCountryCode || "+91");
    if (!parsedPhone.isEmpty && !parsedPhone.isValid) {
      return res.status(400).json({
        status: "failed",
        message: parsedPhone.errorMessage || "Please provide a valid phone number.",
      });
    }

    // Find admin by ID
    const admin = await adminModel.findOne({
      adminId: adminId,
      isActive: true,
    });

    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid or inactive admin ID!",
      });
    }

    // Update phone number and country code
    admin.phone = parsedPhone.isEmpty ? "Not Provided" : parsedPhone.fullNumber;
    admin.phoneCountryCode = parsedPhone.countryCode || "+91";
    await admin.save();

    // Return updated admin data
    return res.status(200).json({
      status: "success",
      message: "Phone number updated successfully!",
      admin: {
        adminId: admin.adminId,
        email: admin.email,
        name: admin.name,
        phone: admin.phone,
        phoneCountryCode: admin.phoneCountryCode,
        isRequestApproved: admin.isRequestApproved,
        isActive: admin.isActive,
        totpEnabled: Boolean(admin.totpEnabled),
        totpEnabledAt: admin.totpEnabledAt || null,
        backupCodesRemaining: Array.isArray(admin.backupCodes)
          ? admin.backupCodes.filter((c) => c && !c.used).length
          : 0,
        createdAt: admin.createdAt,
        lastLogin: admin.lastLogin,
      },
    });
  } catch (error) {
    console.error("Update admin phone error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update phone number.",
      error: error.message,
    });
  }
};

// Send OTP for Admin Phone Verification (Dual-provider: WhatsApp Cloud API + Fast2SMS preserved)
const sendOTPForAdminPhoneVerification = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;
    const { phoneNumber, phoneCountryCode, channel } = req.body;

    if (!adminId) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin session!",
      });
    }

    if (!phoneNumber) {
      return res.status(400).json({
        status: "failed",
        message: "Phone number is required.",
      });
    }

    const parsedPhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    if (!parsedPhone.isValid) {
      return res.status(400).json({
        status: "failed",
        message: parsedPhone.errorMessage || "Please enter a valid mobile number.",
      });
    }

    const cleanPhone = parsedPhone.nationalNumber;
    const fullPhone = parsedPhone.fullNumber;
    const scopeKey = `admin-profile:${adminId}:${fullPhone}`;

    // Verify admin exists and is active
    const admin = await adminModel.findOne({
      adminId: adminId,
      isActive: true,
    });

    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid or inactive admin ID!",
      });
    }

    // Enforce 60-second cooldown per phone number
    const existingPhone =
      (await AdminPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
      })) || (await AdminPhoneNumberModel.findOne({ phoneNumber: cleanPhone }));

    if (existingPhone && existingPhone.otp && existingPhone.otp !== "null") {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(existingPhone.updatedAt).getTime()) / 1000
      );
      if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
        const retryAfterSeconds = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
        return res.status(429).json({
          status: "failed",
          message: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
          retryAfterSeconds,
        });
      }
    }

    const OTP = generatePhoneOtp();
    const delivery = await sendPhoneOtp({
      parsedPhone,
      otp: OTP,
      requestedChannel: channel,
      contextLabel: "Admin",
    });

    const hashedOtp = hashPhoneOtp(OTP, scopeKey);
    const expiresAt = new Date(Date.now() + delivery.expiryMinutes * 60 * 1000);

    if (existingPhone) {
      existingPhone.otp = hashedOtp;
      existingPhone.countryCode = parsedPhone.countryCode;
      existingPhone.channel = delivery.channel;
      existingPhone.expiresAt = expiresAt;
      existingPhone.attempts = 0;
      existingPhone.providerMessageId = delivery.providerMessageId;
      existingPhone.isVerified = false;
      existingPhone.adminId = adminId;
      await existingPhone.save();
    } else {
      const newAdminPhoneNumber = new AdminPhoneNumberModel({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
        otp: hashedOtp,
        channel: delivery.channel,
        expiresAt,
        attempts: 0,
        providerMessageId: delivery.providerMessageId,
        adminId: adminId,
        isVerified: false,
      });
      await newAdminPhoneNumber.save();
    }

    const channelLabel = delivery.channel === "whatsapp" ? "WhatsApp" : "SMS";
    return res.status(200).json({
      status: "success",
      message: delivery.fallbackUsed
        ? "WhatsApp was unavailable, so OTP was sent via SMS. Check your phone!"
        : `OTP sent successfully via ${channelLabel}. Check your ${delivery.channel === "whatsapp" ? "WhatsApp" : "phone"} and verify your OTP!`,
      phoneNumber: fullPhone,
      phoneCountryCode: parsedPhone.countryCode,
      channel: delivery.channel,
      provider: delivery.provider,
      fallbackUsed: delivery.fallbackUsed,
      cooldownSeconds: delivery.cooldownSeconds,
      expiryMinutes: delivery.expiryMinutes,
    });
  } catch (error) {
    console.error("Send admin phone OTP error:", {
      status: error.statusCode || error.response?.status,
      metaCode: error.metaCode,
      message: error.message,
    });
    return res.status(error.statusCode || 400).json({
      status: "failed",
      message:
        error.message ||
        "Failed to send OTP. Please verify your phone number and try again.",
    });
  }
};

// Verify Admin Phone OTP and Update Profile
const verifyAdminPhoneOTP = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;
    const { phoneNumber, phoneCountryCode, otp } = req.body;

    if (!adminId) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin session!",
      });
    }

    if (!phoneNumber || !otp) {
      return res.status(400).json({
        status: "failed",
        message: "Phone number and OTP are required.",
      });
    }

    const parsedPhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    const cleanPhone = parsedPhone.nationalNumber;
    const fullPhone = parsedPhone.fullNumber || cleanPhone;
    const scopeKey = `admin-profile:${adminId}:${fullPhone}`;

    const admin = await adminModel.findOne({
      adminId: adminId,
      isActive: true,
    });

    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid or inactive admin ID!",
      });
    }

    const phoneRecord =
      (await AdminPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
        adminId: adminId,
      })) ||
      (await AdminPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
        adminId: adminId,
      }));

    if (!phoneRecord || !phoneRecord.otp || phoneRecord.otp === "null") {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or expired OTP. Please request a new OTP.",
      });
    }

    if (
      phoneRecord.expiresAt &&
      new Date(phoneRecord.expiresAt).getTime() < Date.now()
    ) {
      phoneRecord.otp = "null";
      phoneRecord.expiresAt = null;
      await phoneRecord.save();
      return res.status(400).json({
        status: "failed",
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    if ((phoneRecord.attempts || 0) >= OTP_MAX_VERIFY_ATTEMPTS) {
      return res.status(429).json({
        status: "failed",
        message: "Too many incorrect attempts. Please request a new OTP.",
      });
    }

    const isMatch = verifyHashedPhoneOtp(phoneRecord.otp, otp, scopeKey);
    if (!isMatch) {
      phoneRecord.attempts = (phoneRecord.attempts || 0) + 1;
      const remaining = Math.max(0, OTP_MAX_VERIFY_ATTEMPTS - phoneRecord.attempts);
      if (remaining === 0) {
        phoneRecord.otp = "null";
        phoneRecord.expiresAt = null;
      }
      await phoneRecord.save();
      return res.status(400).json({
        status: "failed",
        message:
          remaining > 0
            ? `Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
            : "Too many incorrect attempts. Please request a new OTP.",
      });
    }

    admin.phone = fullPhone;
    admin.phoneCountryCode = parsedPhone.countryCode || "+91";
    admin.isPhoneVerified = true;
    await admin.save();

    phoneRecord.isVerified = true;
    phoneRecord.otp = "null";
    phoneRecord.expiresAt = null;
    phoneRecord.attempts = 0;
    await phoneRecord.save();

    return res.status(200).json({
      status: "success",
      message: "Phone number verified and updated successfully!",
      admin: {
        adminId: admin.adminId,
        email: admin.email,
        name: admin.name,
        phone: admin.phone,
        phoneCountryCode: admin.phoneCountryCode,
        isPhoneVerified: admin.isPhoneVerified,
        isRequestApproved: admin.isRequestApproved,
        isActive: admin.isActive,
        totpEnabled: Boolean(admin.totpEnabled),
        totpEnabledAt: admin.totpEnabledAt || null,
        backupCodesRemaining: Array.isArray(admin.backupCodes)
          ? admin.backupCodes.filter((c) => c && !c.used).length
          : 0,
        createdAt: admin.createdAt,
        lastLogin: admin.lastLogin,
      },
    });
  } catch (error) {
    console.error("Verify admin phone OTP error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to verify phone number.",
      error: error.message,
    });
  }
};

// Deactivate Admin Account
const deactivateAdminAccount = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;

    if (!adminId) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin session!",
      });
    }

    // Find admin by ID
    const admin = await adminModel.findOne({
      adminId: adminId,
      isActive: true, // Only allow deactivation if currently active
    });

    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid admin ID or account is already deactivated!",
      });
    }

    // Deactivate the account
    admin.isActive = false;
    await admin.save();
    await revokeAllAdminRefreshTokens(admin.adminId);

    return res.status(200).json({
      status: "success",
      message: "Your admin account has been deactivated successfully. You will be logged out.",
    });
  } catch (error) {
    console.error("Deactivate admin account error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to deactivate admin account.",
      error: error.message,
    });
  }
};

// List all admin access requests (pending + approved)
const getAdminRequests = async (req, res) => {
  try {
    const rawRequests = await adminModel
      .find({})
      .select("-adminKey -totpSecretEncrypted -pendingTotpSecretEncrypted")
      .sort({ isRequestApproved: 1, createdAt: -1 })
      .lean();

    const requests = rawRequests.map(({ backupCodes, ...rest }) => ({
      ...rest,
      totpEnabled: Boolean(rest.totpEnabled),
      backupCodesRemaining: Array.isArray(backupCodes)
        ? backupCodes.filter((c) => c && !c.used).length
        : 0,
    }));

    return res.status(200).json({
      status: "success",
      requests,
    });
  } catch (error) {
    console.error("getAdminRequests error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch admin requests.",
    });
  }
};

// Approve a pending admin access request: generate unique 16-char key & send email
const approveAdminRequest = async (req, res) => {
  try {
    const { adminId } = req.params;
    const targetAdmin = await adminModel.findOne({ adminId });

    if (!targetAdmin) {
      return res.status(404).json({ status: "failed", message: "Admin request not found." });
    }
    if (targetAdmin.isRequestApproved) {
      return res.status(400).json({ status: "failed", message: "This admin request is already approved." });
    }

    const uppercaseAlphanumeric = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let adminKey;
    let isKeyUnique = false;
    while (!isKeyUnique) {
      const nanoid = customAlphabet(uppercaseAlphanumeric, 16);
      adminKey = nanoid();
      const exists = await adminModel.findOne({ adminKey });
      if (!exists) isKeyUnique = true;
    }

    targetAdmin.adminKey = adminKey;
    targetAdmin.isRequestApproved = true;
    targetAdmin.isActive = true;
    await targetAdmin.save();

    let emailSent = true;
    try {
      const emailHtml = adminKeyEmail(targetAdmin.name, adminKey, process.env.EMAIL_FROM);
      await sendMailThroughBrevo({
        to: targetAdmin.email,
        subject: "Admin Access Approved — Expense Management System",
        html: emailHtml,
      });
    } catch (emailErr) {
      emailSent = false;
      console.error("Failed to send admin approval email:", emailErr);
    }

    await logAdminAction({
      req,
      action: "ADMIN_REQUEST_APPROVED",
      targetType: "admin",
      targetId: targetAdmin.adminId,
      targetLabel: targetAdmin.email,
      metadata: { name: targetAdmin.name, emailSent },
    });

    return res.status(200).json({
      status: "success",
      message: emailSent
        ? `Approved ${targetAdmin.name}! Security key sent to ${targetAdmin.email}.`
        : `Approved ${targetAdmin.name}, but email delivery failed. Please check email settings.`,
      emailSent,
    });
  } catch (error) {
    console.error("approveAdminRequest error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to approve admin request.",
    });
  }
};

// Reject & remove a pending unapproved admin access request (and notify requester via email)
const rejectAdminRequest = async (req, res) => {
  try {
    const { adminId } = req.params;
    const reason = (req.body?.reason || req.query?.reason || "").toString().trim();
    const targetAdmin = await adminModel.findOne({ adminId });

    if (!targetAdmin) {
      return res.status(404).json({ status: "failed", message: "Admin request not found." });
    }
    if (targetAdmin.isRequestApproved) {
      return res.status(400).json({
        status: "failed",
        message: "Cannot reject an already approved admin account.",
      });
    }

    const requesterName = targetAdmin.name;
    const requesterEmail = targetAdmin.email;

    await adminModel.deleteOne({ adminId });

    let emailSent = true;
    try {
      const emailHtml = adminRequestRejectedEmail(
        requesterName,
        process.env.EMAIL_FROM,
        reason
      );
      await sendMailThroughBrevo({
        to: requesterEmail,
        subject: "Update on Your Admin Access Request - Expense Management System",
        html: emailHtml,
      });
    } catch (emailErr) {
      emailSent = false;
      console.error("Failed to send admin rejection email:", emailErr);
    }

    await logAdminAction({
      req,
      action: "ADMIN_REQUEST_REJECTED",
      targetType: "admin",
      targetId: adminId,
      targetLabel: requesterEmail,
      metadata: { name: requesterName, reason, emailSent },
    });

    return res.status(200).json({
      status: "success",
      message: emailSent
        ? `Rejected request from ${requesterEmail} and sent notification email.`
        : `Rejected request from ${requesterEmail}, but notification email delivery failed.`,
      emailSent,
    });
  } catch (error) {
    console.error("rejectAdminRequest error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to reject admin request.",
    });
  }
};

// List Contact Us inbox messages
const getContactMessages = async (req, res) => {
  try {
    const messages = await ContactUsMessageModel.find({})
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      status: "success",
      messages,
    });
  } catch (error) {
    console.error("getContactMessages error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch contact messages.",
    });
  }
};

// Reply directly to a Contact Us message via email (accessible to all active admins)
const replyToContactMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const rawSubject = (req.body?.subject || "").toString().trim();
    const replyText = (req.body?.replyMessage || "").toString().trim();

    if (!replyText) {
      return res.status(400).json({
        status: "failed",
        message: "Reply message cannot be empty.",
      });
    }

    const msgDoc = await ContactUsMessageModel.findById(messageId);
    if (!msgDoc) {
      return res.status(404).json({
        status: "failed",
        message: "Contact message not found.",
      });
    }

    const subject = rawSubject || "Re: Your Inquiry — ExpensePro Support";
    const adminInfo = await adminModel
      .findOne({ adminId: req.admin?.adminId })
      .select("adminId name email")
      .lean();

    const repliedByName = adminInfo?.name || "ExpensePro Support Team";
    const emailHtml = contactReplyEmail({
      userName: msgDoc.name,
      originalMessage: msgDoc.message,
      replyMessage: replyText,
      repliedByName,
    });

    await sendMailThroughBrevo({
      to: msgDoc.email,
      subject,
      html: emailHtml,
      replyTo: process.env.EMAIL_FROM || adminInfo?.email || undefined,
    });

    msgDoc.status = "REPLIED";
    msgDoc.replySubject = subject;
    msgDoc.replyText = replyText;
    msgDoc.repliedAt = new Date();
    msgDoc.repliedBy = {
      adminId: adminInfo?.adminId || req.admin?.adminId || null,
      name: repliedByName,
      email: adminInfo?.email || null,
    };
    await msgDoc.save();

    await logAdminAction({
      req,
      action: "CONTACT_REPLIED",
      targetType: "contact_message",
      targetId: String(msgDoc._id),
      targetLabel: msgDoc.email,
      metadata: { subject: msgDoc.replySubject || "" },
    });

    return res.status(200).json({
      status: "success",
      message: `Reply sent to ${msgDoc.email} successfully!`,
      updatedMessage: msgDoc,
    });
  } catch (error) {
    console.error("replyToContactMessage error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to send email reply. Please verify Brevo email settings.",
    });
  }
};

// Delete a resolved Contact Us message
const deleteContactMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const deleted = await ContactUsMessageModel.findByIdAndDelete(messageId);
    if (!deleted) {
      return res.status(404).json({ status: "failed", message: "Message not found." });
    }

    await logAdminAction({
      req,
      action: "CONTACT_DELETED",
      targetType: "contact_message",
      targetId: messageId,
      targetLabel: deleted.email || messageId,
      metadata: { previousStatus: deleted.status },
    });

    return res.status(200).json({
      status: "success",
      message: "Message deleted successfully.",
    });
  } catch (error) {
    console.error("deleteContactMessage error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to delete message.",
    });
  }
};

// Helper: generate unique 16-char uppercase alphanumeric admin key
const generateUniqueAdminKey = async () => {
  const uppercaseAlphanumeric = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let key;
  let isKeyUnique = false;
  while (!isKeyUnique) {
    const nanoid = customAlphabet(uppercaseAlphanumeric, 16);
    key = nanoid();
    const exists = await adminModel.findOne({ adminKey: key });
    if (!exists) isKeyUnique = true;
  }
  return key;
};

// Admin requests deactivation of their OWN account (routed to Super Admin)
const requestSelfDeactivation = async (req, res) => {
  try {
    const adminId = req.admin?.adminId;
    const reason = (req.body?.reason || "").toString().trim();

    const admin = await adminModel.findOne({ adminId, isActive: true, isRequestApproved: true });
    if (!admin) {
      return res.status(404).json({ status: "failed", message: "Admin account not found." });
    }
    if ((admin.role || "ADMIN") === "SUPER_ADMIN") {
      return res.status(400).json({
        status: "failed",
        message: "Super Admin accounts cannot submit a deactivation request.",
      });
    }
    if (admin.deactivationRequest?.isPending) {
      return res.status(400).json({
        status: "failed",
        message: "You already have a pending deactivation request.",
      });
    }

    admin.deactivationRequest = {
      isPending: true,
      reason,
      requestedAt: new Date(),
      reviewedAt: null,
      reviewedBy: null,
    };
    await admin.save();

    // Notify all active Super Admins + confirm to requester
    const superAdmins = await adminModel.find({
      role: "SUPER_ADMIN",
      isActive: true,
      isRequestApproved: true,
    });
    for (const sa of superAdmins) {
      try {
        await sendMailThroughBrevo({
          to: sa.email,
          subject: `Admin Deactivation Request from ${admin.name}`,
          html: adminDeactivationRequestedEmail({
            recipientName: sa.name,
            adminName: admin.name,
            adminEmail: admin.email,
            reason,
            isForSuperAdmin: true,
          }),
        });
      } catch (e) {
        console.error("Failed to notify super admin of deactivation request:", e.message);
      }
    }
    try {
      await sendMailThroughBrevo({
        to: admin.email,
        subject: "Your Admin Deactivation Request Was Submitted",
        html: adminDeactivationRequestedEmail({
          adminName: admin.name,
          adminEmail: admin.email,
          reason,
          isForSuperAdmin: false,
        }),
      });
    } catch (e) {
      console.error("Failed to send deactivation confirmation email:", e.message);
    }

    return res.status(200).json({
      status: "success",
      message: "Deactivation request submitted. Super Admin will review and notify you via email.",
      deactivationRequest: admin.deactivationRequest,
    });
  } catch (error) {
    console.error("requestSelfDeactivation error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to submit deactivation request." });
  }
};

// Admin cancels their OWN pending deactivation request
const cancelSelfDeactivationRequest = async (req, res) => {
  try {
    const admin = await adminModel.findOne({ adminId: req.admin.adminId, isActive: true });
    if (!admin || !admin.deactivationRequest?.isPending) {
      return res.status(400).json({ status: "failed", message: "No pending deactivation request found." });
    }
    admin.deactivationRequest = {
      isPending: false,
      reason: "",
      requestedAt: null,
      reviewedAt: null,
      reviewedBy: null,
    };
    await admin.save();
    return res.status(200).json({
      status: "success",
      message: "Deactivation request cancelled.",
    });
  } catch (error) {
    console.error("cancelSelfDeactivationRequest error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to cancel request." });
  }
};

// SUPER ADMIN: Directly deactivate an active ADMIN account
const superAdminDeactivateAdmin = async (req, res) => {
  try {
    const { adminId } = req.params;
    const reason = (req.body?.reason || "").toString().trim();

    if (adminId === req.admin.adminId) {
      return res.status(400).json({ status: "failed", message: "You cannot deactivate your own Super Admin account." });
    }

    const target = await adminModel.findOne({ adminId, isRequestApproved: true });
    if (!target) {
      return res.status(404).json({ status: "failed", message: "Admin account not found." });
    }
    if ((target.role || "ADMIN") === "SUPER_ADMIN") {
      return res.status(400).json({ status: "failed", message: "Cannot deactivate another Super Admin." });
    }
    if (!target.isActive) {
      return res.status(400).json({ status: "failed", message: "This admin account is already deactivated." });
    }

    target.isActive = false;
    target.deactivationRequest = {
      isPending: false,
      reason,
      requestedAt: target.deactivationRequest?.requestedAt || null,
      reviewedAt: new Date(),
      reviewedBy: req.admin.email,
    };
    await target.save();
    await revokeAllAdminRefreshTokens(target.adminId);

    let emailSent = true;
    try {
      await sendMailThroughBrevo({
        to: target.email,
        subject: "Your Admin Account Has Been Deactivated - Expense Management System",
        html: adminAccountDeactivatedEmail({ adminName: target.name, reason, approvedRequest: false }),
      });
    } catch (e) {
      emailSent = false;
      console.error("Failed to send admin deactivated email:", e.message);
    }

    await logAdminAction({
      req,
      action: "ADMIN_DEACTIVATED",
      targetType: "admin",
      targetId: target.adminId,
      targetLabel: target.email,
      metadata: { name: target.name, reason, emailSent },
    });

    return res.status(200).json({
      status: "success",
      message: emailSent
        ? `Deactivated ${target.name} and sent notification email.`
        : `Deactivated ${target.name}, but email notification failed.`,
      emailSent,
    });
  } catch (error) {
    console.error("superAdminDeactivateAdmin error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to deactivate admin account." });
  }
};

// SUPER ADMIN: Reactivate a deactivated ADMIN account with a brand-new 16-char admin key
const superAdminReactivateAdmin = async (req, res) => {
  try {
    const { adminId } = req.params;
    const target = await adminModel.findOne({ adminId, isRequestApproved: true });
    if (!target) {
      return res.status(404).json({ status: "failed", message: "Admin account not found." });
    }
    if (target.isActive) {
      return res.status(400).json({ status: "failed", message: "This admin account is already active." });
    }

    const newAdminKey = await generateUniqueAdminKey();
    target.adminKey = newAdminKey;
    target.isActive = true;
    target.deactivationRequest = {
      isPending: false,
      reason: "",
      requestedAt: null,
      reviewedAt: new Date(),
      reviewedBy: req.admin.email,
    };
    await target.save();
    await revokeAllAdminRefreshTokens(target.adminId);

    let emailSent = true;
    try {
      await sendMailThroughBrevo({
        to: target.email,
        subject: "Admin Account Reactivated - New Security Key",
        html: adminAccountReactivatedEmail({ adminName: target.name, newAdminKey }),
      });
    } catch (e) {
      emailSent = false;
      console.error("Failed to send admin reactivated email:", e.message);
    }

    await logAdminAction({
      req,
      action: "ADMIN_REACTIVATED",
      targetType: "admin",
      targetId: target.adminId,
      targetLabel: target.email,
      metadata: { name: target.name, emailSent },
    });

    return res.status(200).json({
      status: "success",
      message: emailSent
        ? `Reactivated ${target.name} and emailed a brand-new security key.`
        : `Reactivated ${target.name}, but email delivery failed.`,
      emailSent,
    });
  } catch (error) {
    console.error("superAdminReactivateAdmin error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to reactivate admin account." });
  }
};

// SUPER ADMIN: Approve a pending self-deactivation request
const approveDeactivationRequest = async (req, res) => {
  try {
    const { adminId } = req.params;
    const note = (req.body?.reason || "").toString().trim();
    const target = await adminModel.findOne({ adminId, isRequestApproved: true });
    if (!target || !target.deactivationRequest?.isPending) {
      return res.status(404).json({ status: "failed", message: "Pending deactivation request not found." });
    }

    target.isActive = false;
    target.deactivationRequest.isPending = false;
    target.deactivationRequest.reviewedAt = new Date();
    target.deactivationRequest.reviewedBy = req.admin.email;
    await target.save();
    await revokeAllAdminRefreshTokens(target.adminId);

    let emailSent = true;
    try {
      await sendMailThroughBrevo({
        to: target.email,
        subject: "Admin Deactivation Request Approved",
        html: adminAccountDeactivatedEmail({
          adminName: target.name,
          reason: note || target.deactivationRequest.reason || "",
          approvedRequest: true,
        }),
      });
    } catch (e) {
      emailSent = false;
      console.error("Failed to send deactivation approved email:", e.message);
    }

    await logAdminAction({
      req,
      action: "ADMIN_DEACTIVATION_APPROVED",
      targetType: "admin",
      targetId: target.adminId,
      targetLabel: target.email,
      metadata: { name: target.name, note, emailSent },
    });

    return res.status(200).json({
      status: "success",
      message: emailSent
        ? `Approved deactivation for ${target.name} and sent email notification.`
        : `Approved deactivation for ${target.name}, but email delivery failed.`,
      emailSent,
    });
  } catch (error) {
    console.error("approveDeactivationRequest error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to approve deactivation request." });
  }
};

// SUPER ADMIN: Reject a pending self-deactivation request
const rejectDeactivationRequest = async (req, res) => {
  try {
    const { adminId } = req.params;
    const note = (req.body?.reason || "").toString().trim();
    const target = await adminModel.findOne({ adminId, isRequestApproved: true });
    if (!target || !target.deactivationRequest?.isPending) {
      return res.status(404).json({ status: "failed", message: "Pending deactivation request not found." });
    }

    target.deactivationRequest.isPending = false;
    target.deactivationRequest.reviewedAt = new Date();
    target.deactivationRequest.reviewedBy = req.admin.email;
    await target.save();

    let emailSent = true;
    try {
      await sendMailThroughBrevo({
        to: target.email,
        subject: "Admin Deactivation Request Declined",
        html: adminDeactivationRejectedEmail({ adminName: target.name, reason: note }),
      });
    } catch (e) {
      emailSent = false;
      console.error("Failed to send deactivation rejected email:", e.message);
    }

    await logAdminAction({
      req,
      action: "ADMIN_DEACTIVATION_REJECTED",
      targetType: "admin",
      targetId: target.adminId,
      targetLabel: target.email,
      metadata: { name: target.name, note, emailSent },
    });

    return res.status(200).json({
      status: "success",
      message: emailSent
        ? `Declined deactivation request for ${target.name} and notified via email.`
        : `Declined deactivation request for ${target.name}, but email delivery failed.`,
      emailSent,
    });
  } catch (error) {
    console.error("rejectDeactivationRequest error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to reject deactivation request." });
  }
};

// Read-only: List scheduled / cancelled / completed user account deletion requests
const getDeletionRequests = async (req, res) => {
  try {
    const requests = await AccountDeletionRequestModel.find({})
      .sort({ status: 1, scheduledDeletionAt: 1, createdAt: -1 })
      .lean();
    return res.status(200).json({ status: "success", requests });
  } catch (error) {
    console.error("getDeletionRequests error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to fetch deletion requests." });
  }
};

module.exports = {
  requestAdminAccess,
  adminLogin,
  getDashboardData,
  getAdminProfile,
  updateAdminName,
  updateAdminPhone,
  sendOTPForAdminPhoneVerification,
  verifyAdminPhoneOTP,
  deactivateAdminAccount,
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
};
