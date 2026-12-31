const userModel = require("../models/userModel");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const validator = require("validator");
const transporter = require("../config/emailConfig");
const CLIENT_URL = require("../utils/baseURL");
const UserTokenModel = require("../models/userTokenModel");
const refreshTokenModel = require("../models/refreshTokenModel");
const emailVerificationEmail = require("../utils/emailTemplates/emailVerificationEmail");
const resetPasswordEmail = require("../utils/emailTemplates/resetPasswordEmail");
const resetPasswordSuccess = require("../utils/emailTemplates/resetPasswordSuccess");
const changedPasswordSuccess = require("../utils/emailTemplates/changedPasswordSuccess");
const UserOTPModel = require("../models/userOTPModel");
const OTPVerificationEmail = require("../utils/emailTemplates/OTPVerificationEmail");
const axios = require("axios");
const UserPhoneNumberModel = require("../models/userPhoneNumberModel");
const { parsePhoneInput } = require("../utils/phoneUtils");
const { getFeatureFlags } = require("../services/featureFlagService");
const {
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_MAX_VERIFY_ATTEMPTS,
  getPhoneOtpConfig,
  generatePhoneOtp,
  hashPhoneOtp,
  verifyHashedPhoneOtp,
  sendPhoneOtp,
} = require("../utils/otpDeliveryService");
const crypto = require("crypto");

const { customAlphabet } = require("nanoid");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const sendMailThroughBrevo = require("../services/brevoEmailService");
const alphabet =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

// Create access token (short-lived)
const createToken = (expenseAppUserId) => {
  const jwtSecreteKey = process.env.JWT_SECRETE_KEY;

  return jwt.sign({ expenseAppUserId }, jwtSecreteKey, {
    expiresIn: process.env.EXPIRE_IN,
  });
};

// Create refresh token (long-lived - 7 days)
const createRefreshToken = () => {
  // Generate a secure random token
  return crypto.randomBytes(64).toString("hex");
};

// Save refresh token to database
const saveRefreshToken = async (expenseAppUserId, refreshToken, req = null) => {
  try {
    // Deactivate old refresh tokens for this user (optional: keep only one active token per user)
    // Or keep multiple tokens for multiple devices
    // For now, we'll keep multiple tokens (one per device/session)
    
    const expirationDate = new Date();
    expirationDate.setDate(expirationDate.getDate() + 7); // 7 days from now

    const refreshTokenDoc = new refreshTokenModel({
      expenseAppUserId,
      refreshToken,
      expiresAt: expirationDate,
      isActive: true,
      deviceInfo: req?.headers["user-agent"] || null,
      ipAddress: req?.ip || req?.connection?.remoteAddress || null,
    });

    await refreshTokenDoc.save();
    return refreshTokenDoc;
  } catch (error) {
    console.error("Error saving refresh token:", error);
    throw error;
  }
};

//Register Callback: Login not required
const registerController = async (req, res) => {
  const { name, email, phoneNumber, phoneCountryCode, password, acceptedTerms, termsVersion } = req.body;

  try {
    // Check dynamic runtime signup flag controlled by Super Admin
    const flags = await getFeatureFlags();
    if (!flags.allowNewRegistrations) {
      return res.status(503).json({
        status: "failed",
        message: "New user registrations are temporarily paused. Please try again later.",
      });
    }

    // Require explicit acceptance of Terms & Conditions and Privacy Policy
    if (acceptedTerms !== true) {
      return res.status(400).json({
        status: "failed",
        message: "You must accept the Terms & Conditions and Privacy Policy to create an account.",
      });
    }

    // Ckeck for any field should not be empty
    if (!name || !email || !password) {
      console.log("All fields are required!");
      return res.status(400).json({
        Status: "failed",
        message: "All fields are required...!",
      });
    }

    // Validate the email that email entered is in correct email format
    if (!validator.isEmail(email)) {
      return res
        .status(400)
        .json({ Status: "failed", message: "Email must be a valid email..." });
    }

    // For strong password
    if (!validator.isStrongPassword(password)) {
      return res.status(400).json({
        Status: "failed",
        message:
          "Password must be a strong password which includes capital letters, small letters and numbers...!",
      });
    }

    // Check that that user with this email already exist or not
    const user = await userModel.findOne({ email: email });
    if (user) {
      return res.status(400).json({
        status: "failed",
        message: "User already exists...",
      });
    }

    // Check if user has already signed up with Google using the same email
    // Note: Email/password users and Google users are separate, but we prevent duplicate emails
    const googleUser = await GoogleAuthUserModel.findOne({ email: email });
    if (googleUser) {
      return res.status(400).json({
        status: "failed",
        message: "This email is already registered with Google Sign-In. Please use Google Sign-In to login.",
      });
    }

    // Creating a hashCode for password and keep this hashcode in database
    // instead of actual password
    const salt = await bcrypt.genSalt(Number(process.env.BCRYPT_SALT));
    const passwordHashingCode = await bcrypt.hash(password, salt);

    // Generate a Nano ID for user
    const nanoid = customAlphabet(alphabet, 10); // 10 is the length of the Nano ID
    const nanoId = nanoid();

    // Parse optional phone number with per-country digit validation (default +91)
    const parsedPhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    let isSignupPhoneVerified = false;
    if (!parsedPhone.isEmpty) {
      if (!parsedPhone.isValid) {
        return res.status(400).json({
          status: "failed",
          message: parsedPhone.errorMessage || "Please enter a valid mobile number.",
        });
      }

      // If user chose to provide a phone number during registration, require recent OTP verification (30 min window)
      const verifiedWindowMs = 30 * 60 * 1000;
      const verifiedRecord =
        (await UserPhoneNumberModel.findOne({
          phoneNumber: parsedPhone.nationalNumber,
          countryCode: parsedPhone.countryCode,
          isVerified: true,
        })) ||
        (await UserPhoneNumberModel.findOne({
          phoneNumber: parsedPhone.nationalNumber,
          isVerified: true,
        }));

      const isRecentlyVerified =
        verifiedRecord &&
        Date.now() - new Date(verifiedRecord.updatedAt).getTime() <= verifiedWindowMs;

      if (!isRecentlyVerified) {
        return res.status(400).json({
          status: "failed",
          message:
            "Please verify your phone number with OTP before completing registration, or leave the phone field blank.",
        });
      }

      isSignupPhoneVerified = true;
    }

    // Now create and save the user in database
    const newUser = new userModel({
      expenseAppUserId: nanoId,
      name: name,
      email: email,
      phoneNumber: parsedPhone.isEmpty ? "Not Provided" : parsedPhone.fullNumber,
      phoneCountryCode: parsedPhone.countryCode || "+91",
      isPhoneVerified: isSignupPhoneVerified,
      password: passwordHashingCode,
      acceptedTerms: true,
      acceptedTermsAt: new Date(),
      termsVersion: termsVersion || "2026-12",
    });

    await newUser.save();

    // For jwt token (access token)
    const jwt_token = createToken(newUser.expenseAppUserId);
    
    // Generate refresh token
    const refresh_token = createRefreshToken();
    await saveRefreshToken(newUser.expenseAppUserId, refresh_token, req);

    // Now create model in UserTokenModel for verification of email and save it
    const userToken = new UserTokenModel({
      expenseAppUserId: newUser.expenseAppUserId,
      token: jwt_token,
    });

    await userToken.save();

    const emailVerificationLink = `${CLIENT_URL}/email-verification/${newUser.expenseAppUserId}/${jwt_token}`;
    // Now Send Email

    try {
      info = await sendMailThroughBrevo({
        to: newUser.email,
        subject: "Welcome! Please verify your email",
        html: emailVerificationEmail(newUser, emailVerificationLink, process.env.EMAIL_FROM) // Your HTML generator
      });
    } catch (error) {
      console.error("Email verifications mail failed to send...! Error:", error);
      return res.status(400).json({
        status: "failed",
        message: "Email verifications mail failed to send...!",
      });
    }

    // try {
    //   await transporter.sendMail({
    //     from: {
    //       name: "Expense Management System",
    //       address: process.env.EMAIL_FROM,
    //     },
    //     to: newUser.email,
    //     subject: "Please verify your email address",
    //     html: emailVerificationEmail(
    //       newUser,
    //       emailVerificationLink,
    //       process.env.EMAIL_FROM
    //     ),
    //   });
    // } catch (error) {
    //   console.error("Email verifications mail failed to send...! Error:", error);
    //   return res.status(400).json({
    //     status: "failed",
    //     message: "Email verifications mail failed to send...!",
    //   });
    // }
    
    return res.status(200).json({
      success: true,
      registeredWith: "EMAIL", // Flag to identify email/password users
      newUser: {
        expenseAppUserId: newUser.expenseAppUserId,
        name: newUser.name,
        token: jwt_token,
        refreshToken: refresh_token,
        isVerified: newUser.isVerified,
      },
      Status: "Success",
      message: "Successfully Registered...!",
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Unable to register...!",
    });
  }
};

const verifyEmail = async (req, res) => {
  const { expenseAppUserId, token } = req.params;
  try {
    const user = await UserTokenModel.findOne({
      expenseAppUserId: expenseAppUserId,
    });
    if (!user) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired Token (Token not found)...!",
      });
    }

    const paramsToken = String(token);

    if (user.token !== paramsToken) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired Token...!",
      });
    }

    const result = await userModel.findOneAndUpdate(
      { expenseAppUserId: expenseAppUserId },
      {
        $set: { isVerified: true },
      }
    );

    // Now delete the token from UserTokenModel
    await UserTokenModel.findOneAndDelete({
      expenseAppUserId: user.expenseAppUserId,
    });

    return res.status(200).json({
      status: "success",
      message: "Email verified successfully",
      result,
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Something went wrong in email verification...!",
    });
  }
};

// Send Email vefication for OTP verification: Login not required
const sendEmailForOTPVerification = async (req, res) => {
  const { email } = req.body;
  try {
    if (!email) {
      return res
        .status(400)
        .json({ status: "failed", message: "Email field required...!" });
    }

    const user = await userModel.findOne({ email: email });
    if (!user) {
      return res
        .status(400)
        .json({ status: "failed", message: "User doesn't exist...!" });
    }

    // Generate OTP: 6 digit random number
    const OTP = Math.floor(100000 + Math.random() * 900000);

    // Now send the OTP to user's email
    try {
      info = await sendMailThroughBrevo({
        to: user.email,
        subject: "OTP for Email Verification",
        html: OTPVerificationEmail(user, OTP, process.env.EMAIL_FROM) // Your HTML generator
      });
    } catch (error) {
      console.error("OTP verification mail failed to send...! Error:", error);
      return res.status(400).json({
        status: "failed",
        message: "OTP verification mail failed to send...!",
      });
    }

    const userOTP = await UserOTPModel.findOne({
      expenseAppUserId: user.expenseAppUserId,
    });
    // If user is already created then update the OTP in database
    if (userOTP) {
      const updatedOTP = await UserOTPModel.findOneAndUpdate(
        { expenseAppUserId: userOTP.expenseAppUserId },
        {
          $set: { otp: String(OTP) },
        }
      );
    } else {
      // Now create model in UserOTPModel for verification of email and save it
      const newUserOTP = new UserOTPModel({
        expenseAppUserId: user.expenseAppUserId,
        otp: String(OTP),
      });
      await newUserOTP.save();
    }

    return res.status(200).json({
      status: "success",
      message: "OTP sent successfully. Please Check Your Email...!",
      email: user.email,
      expenseAppUserId: user.expenseAppUserId,
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Something went wrong in sending OTP for email verification...!",
    });
  }
};

//Verify Email through OTP: Login not required
const verifyEmailThroughOTP = async (req, res) => {
  const { expenseAppUserId } = req.params;
  const { otp } = req.body;
  try {
    const user = await userModel.findOne({
      expenseAppUserId: expenseAppUserId,
    });
    if (!user) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired OTP...!",
      });
    }

    const userOTP = await UserOTPModel.findOne({
      expenseAppUserId: expenseAppUserId,
    });
    if (!userOTP) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired OTP...!",
      });
    }

    const OTP = String(otp);
    // console.log("OTP: ", OTP);
    // console.log("userOTP: ", userOTP.otp);
    if (userOTP.otp !== OTP) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired OTP, Problem in otp...!",
      });
    }

    const result = await userModel.findOneAndUpdate(
      { expenseAppUserId: expenseAppUserId },
      {
        $set: { isVerified: true },
      }
    ); // Update the isVerified field in userModel

    // Now delete the OTP from UserOTPModel
    await UserOTPModel.findOneAndDelete({
      expenseAppUserId: userOTP.expenseAppUserId,
    });

    return res.status(200).json({
      status: "success",
      message:
        "Email verification through OTP has been verified successfully...!",
      result,
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Something went wrong in email verification through OTP...!",
    });
  }
};

// Login Callback: Login not required
const loginControllerThroughEmail = async (req, res) => {
  const { email, password } = req.body;

  try {
    // Ckeck that any field not be empty
    if (!email || !password) {
      return res.status(400).json({
        Status: "failed",
        message: "All fields are required...!",
      });
    }

    const user = await userModel.findOne({ email: email });
    if (!user) {
      return res
        .status(400)
        .json({ Status: "failed", message: "Invalid email or password...!" });
    }

    // Validate user password
    const validatePassword = await bcrypt.compare(password, user.password);
    if (user.email !== email || !validatePassword) {
      return res.status(400).json({
        Status: "failed",
        message: "Invalid email or Password...!",
      });
    }

    if (user.isSuspended) {
      return res.status(403).json({
        status: "failed",
        Status: "failed",
        code: "ACCOUNT_SUSPENDED",
        message: user.suspendedReason
          ? `Your account is temporarily suspended: ${user.suspendedReason}`
          : "Your account is temporarily suspended. Please contact support.",
      });
    }

    // Now start the JWT process here
    const jwt_token = createToken(user.expenseAppUserId);
    
    // Generate refresh token
    const refresh_token = createRefreshToken();
    await saveRefreshToken(user.expenseAppUserId, refresh_token, req);

    // If user is not verified then send email verification link again
    if (!user.isVerified) {
      const result = await UserTokenModel.findOne({
        expenseAppUserId: user.expenseAppUserId,
      });
      if (result) {
        // Update the token in UserTokenModel
        const newToken = jwt_token;
        const updatedToken = await UserTokenModel.findOneAndUpdate(
          { expenseAppUserId: user.expenseAppUserId },
          {
            $set: { token: newToken },
          }
        );
      } else {
        // Now create model in UserTokenModel for verification of email and save it
        const userToken = new UserTokenModel({
          expenseAppUserId: user.expenseAppUserId,
          token: jwt_token,
        });
        await userToken.save();
      }

      const emailVerificationLink = `${CLIENT_URL}/email-verification/${user.expenseAppUserId}/${jwt_token}`;
      // Now Send Email
      try {
        info = await sendMailThroughBrevo({
          to: user.email,
          subject: "Welcome! Please verify your email",
          html: emailVerificationEmail(user, emailVerificationLink, process.env.EMAIL_FROM) // Your HTML generator
        });
      } catch (error) {
        console.error("Email verifications mail failed to send...! Error:", error);
        return res.status(400).json({
          status: "failed",
          message: "Email verifications mail failed to send...!",
        });
      }

      return res.status(400).json({
        status: "failed",
        message:
          "Email not verified. Please check your email (in spam folder also) and verify your email...!",
      });
    }

    return res.status(200).json({
      success: true,
      registeredWith: "EMAIL", // Flag to identify email/password users
      user: {
        expenseAppUserId: user.expenseAppUserId,
        name: user.name,
        token: jwt_token,
        refreshToken: refresh_token,
        isVerified: user.isVerified,
      },
      Status: "Success",
      message: "Successfully LoggedIn...!",
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Unable to login. Please try again..!",
    });
  }
};

// Controller for fetching details of Logged User: Login required
const loggedUser = async (req, res) => {
  const user = req.user;

  res.send({
    user: {
      name: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber ?? "Not Provided",
      phoneCountryCode: user.phoneCountryCode || "+91",
      isPhoneVerified: user.isPhoneVerified ?? false,
      upiId: user.upiId || "",
      preferredCurrency: user.preferredCurrency || "INR",
      numberFormat: user.numberFormat || "indian",
      address: user.address ?? "Not Provided",
      favouriteSport: user.favouriteSport ?? "Not Provided",
      birthDate: user.birthDate ?? "",
      gender: user.gender ?? "Prefer not to say",
      isVerified: user.isVerified ?? false,
      secondaryEmail: user.secondaryEmail ?? null,
      isSecondaryEmailVerified: user.isSecondaryEmailVerified ?? false,
      createdAt: user.createdAt,
    },
  });
};


// Controller for user profile update: Login required
const updateUserProfile = async (req, res) => {
  const { name, email, phoneNumber, phoneCountryCode, address, birthDate, favouriteSport, gender } =
    req.body;

  console.log("Req body: ", req.body);
  try {
    if (
      !name ||
      !email ||
      !phoneNumber ||
      !address ||
      !birthDate ||
      !favouriteSport ||
      !gender
    ) {
      return res
        .status(400)
        .json({ status: "failed", message: "All fields are required...!" });
    }

    const parsedProfilePhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    if (!parsedProfilePhone.isEmpty && !parsedProfilePhone.isValid) {
      return res.status(400).json({
        status: "failed",
        message: parsedProfilePhone.errorMessage || "Please enter a valid mobile number.",
      });
    }
    const normalizedPhone = parsedProfilePhone.isEmpty
      ? "Not Provided"
      : parsedProfilePhone.fullNumber;

    // Check if user exists in regular userModel or GoogleAuthUserModel
    const user = await userModel.findOne({ expenseAppUserId: req.user.expenseAppUserId });
    const googleUser = await GoogleAuthUserModel.findOne({ expenseAppUserId: req.user.expenseAppUserId });

    if (!user && !googleUser) {
      return res.status(400).json({
        status: "failed",
        message: "User doesn't exist or Unauthorize user...!",
      });
    }

    // Update regular user if exists
    if (user) {
      const updateData = {
        name: name,
        email: email,
        address: address,
        birthDate: String(birthDate),
        favouriteSport: favouriteSport,
        gender: gender,
      };
      
      // Only update phoneNumber if it's different, and preserve isPhoneVerified status
      // If phone number is being changed, isPhoneVerified should be handled by phone OTP verification endpoint
      if (normalizedPhone !== user.phoneNumber) {
        updateData.phoneNumber = normalizedPhone;
        updateData.phoneCountryCode = parsedProfilePhone.countryCode || "+91";
        // If phone number is changed, reset verification status (will be set to true after OTP verification)
        updateData.isPhoneVerified = false;
      } else {
        // Keep existing phone number and verification status
        updateData.phoneNumber = user.phoneNumber;
        // Don't update isPhoneVerified if phone number hasn't changed
      }

      await userModel.findOneAndUpdate(
        { expenseAppUserId: req.user.expenseAppUserId },
        { $set: updateData }
      );
    }

    // Update Google auth user if exists
    if (googleUser) {
      const updateData = {
        name: name,
        email: email,
        address: address,
        birthDate: String(birthDate),
        favouriteSport: favouriteSport,
        gender: gender,
      };
      
      // Only update phoneNumber if it's different, and preserve isPhoneVerified status
      if (normalizedPhone !== googleUser.phoneNumber) {
        updateData.phoneNumber = normalizedPhone;
        updateData.phoneCountryCode = parsedProfilePhone.countryCode || "+91";
        updateData.isPhoneVerified = false;
      } else {
        updateData.phoneNumber = googleUser.phoneNumber;
      }

      await GoogleAuthUserModel.findOneAndUpdate(
        { expenseAppUserId: req.user.expenseAppUserId },
        { $set: updateData }
      );
    }

    return res.status(200).json({
      status: "success",
      message: "User profile updated successfully",
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Something went wrong in updating user profile...!",
    });
  }
};

// Reset User Password : Login required
// MiddlwWare: checkUserAuth is used here
// This is for if user is logged in then he can reset his password
const changePassword = async (req, res) => {
  const { oldPassword, newPassword, confirmPassword } = req.body;
  try {
    if (!oldPassword || !newPassword || !confirmPassword) {
      return res
        .status(400)
        .json({ status: "failed", message: "All fields are required...!" });
    }

    // BTW No need of this validation because user is already logged in
    if (!req.user) {
      return res.status(400).json({
        status: "failed",
        message: "Unauthorize user...!",
      });
    }

    // Check if user is a Google auth user - they cannot change password
    const googleUser = await GoogleAuthUserModel.findOne({
      expenseAppUserId: req.user.expenseAppUserId,
    });
    if (googleUser) {
      return res.status(400).json({
        status: "failed",
        message: "Password change is not available for Google Sign-In users. Please use Google to manage your account.",
      });
    }

    // Validate user password first - only for email/password users
    const user = await userModel.findOne({
      expenseAppUserId: req.user.expenseAppUserId,
    });
    
    if (!user) {
      return res.status(400).json({
        status: "failed",
        message: "User not found...!",
      });
    }

    const validatePassword = await bcrypt.compare(oldPassword, user.password);
    if (!validatePassword) {
      return res.status(400).json({
        Status: "failed",
        message: "Incorrect old password...!",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        status: "failed",
        message: "Password and confirm password mismatched...!",
      });
    }

    if (oldPassword === newPassword) {
      return res.status(400).json({
        status: "failed",
        message: "Old Password and New Password should not be same...!",
      });
    }

    const salt = await bcrypt.genSalt(Number(process.env.BCRYPT_SALT));
    const newHashPassword = await bcrypt.hash(newPassword, salt);

    const result = await userModel.findOneAndUpdate(
      { expenseAppUserId: req.user.expenseAppUserId },
      {
        $set: { password: newHashPassword },
      }
    );

    // Send the mail to user that his password has been changed successfully.
    try {
      info = await sendMailThroughBrevo({
        to: user.email,
        subject: "Congratulation! Your password has been changed successfully",
        html: changedPasswordSuccess(user, process.env.EMAIL_FROM) // Your HTML generator
      });
    } catch (error) {
      console.error("Password changed success mail failed to send...! Error:", error);
      return res.status(400).json({
        status: "failed",
        message: "Password changed success mail failed to send...!",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "User password changed successfully",
      result,
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Something went wrong in reset user password...!",
    });
  }
};

// Send User Password Reset Email: Login not required
const sendUserPasswordResetEmail = async (req, res) => {
  const { email } = req.body;
  try {
    if (!email) {
      return res
        .status(400)
        .json({ status: "failed", message: "Email field required...!" });
    }

    // Check if user is a Google auth user - they cannot reset password
    const googleUser = await GoogleAuthUserModel.findOne({ email: email });
    if (googleUser) {
      return res.status(400).json({
        status: "failed",
        message: "This email is registered with Google Sign-In. Password reset is not available. Please use Google Sign-In to access your account.",
      });
    }

    const user = await userModel.findOne({ email: email });
    if (!user) {
      return res
        .status(400)
        .json({ status: "failed", message: "User doesn't exist...!" });
    }
    const secrete = user.expenseAppUserId + process.env.JWT_SECRETE_KEY;
    const token = jwt.sign(
      { expenseAppUserId: user.expenseAppUserId },
      secrete,
      {
        expiresIn: "60m",
      }
    );

    const reset_password_link = `${CLIENT_URL}/reset-password/${user.expenseAppUserId}/${token}`;

    // Now Send Email
    try {
      info = await sendMailThroughBrevo({
        to: user.email,
        subject: "Reset your Expense Management System account password",
        html: resetPasswordEmail(user,reset_password_link, process.env.EMAIL_FROM) // Your HTML generator
      });
    } catch (error) {
      console.error("Password reset mail failed to send...! Error:", error);
      return res.status(400).json({
        status: "failed",
        message: "Password reset mail failed to send...!",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Password Reset Email Sent. Please Check Your Email...!",
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Something went wrong in sending user password reset email...!",
    });
  }
};

const resetUserPasswordThroughForgotPassword = async (req, res) => {
  const { password, confirmPassword } = req.body;
  const { expenseAppUserId, token } = req.params; // by params we get things which is in links
  try {
    if (!password || !confirmPassword) {
      return res
        .status(400)
        .json({ status: "failed", message: "All fields are required...!" });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        status: "failed",
        message: "Password and confirm password mismatched...!",
      });
    }

    const user = await userModel.findOne({
      expenseAppUserId: expenseAppUserId,
    });

    const new_secrete = user.expenseAppUserId + process.env.JWT_SECRETE_KEY;
    const payload = jwt.verify(token, new_secrete);

    if (!payload) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired Token...!",
      });
    }

    // Now hash password and update in database
    const salt = await bcrypt.genSalt(Number(process.env.BCRYPT_SALT));
    const newHashPassword = await bcrypt.hash(password, salt);

    const result = await userModel.findOneAndUpdate(
      { expenseAppUserId: user.expenseAppUserId },
      {
        $set: { password: newHashPassword },
      }
    );

    // Send the mail to user that his password has been reset successfully.
    try {
      info = await sendMailThroughBrevo({
        to: user.email,
        subject: "Congratulations! Your password has been reset successfully",
        html: resetPasswordSuccess(user, process.env.EMAIL_FROM) // Your HTML generator
      });
    } catch (error) {
      console.error("Password reset success mail failed to send...! Error:", error);
      return res.status(400).json({
        status: "failed",
        message: "Password reset success mail failed to send...!",
      });
    }
    
    return res.status(200).json({
      status: "success",
      message: "User password reset successfully",
      result,
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message: "Something went wrong in reset user password...!",
    });
  }
};

// Public phone OTP capability config (never exposes secrets)
const getPhoneOtpConfigHandler = (req, res) => {
  const config = getPhoneOtpConfig();
  return res.status(200).json({
    status: "success",
    ...config,
  });
};

// Fot OTP Verification through Mobile Number (Dual-provider: WhatsApp Cloud API + Fast2SMS preserved)
const sendOTPForMobileVerification = async (req, res) => {
  const { phoneNumber, phoneCountryCode, channel } = req.body;

  try {
    if (!phoneNumber) {
      return res.status(400).json({
        status: "failed",
        message: "Phone number field required.",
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
    const scopeKey = `user:${fullPhone}`;

    // Enforce 60-second cooldown between OTP requests for the same phone number
    const existingOtpRecord = await UserPhoneNumberModel.findOne({
      phoneNumber: cleanPhone,
      countryCode: parsedPhone.countryCode,
    }) || await UserPhoneNumberModel.findOne({ phoneNumber: cleanPhone });

    if (existingOtpRecord && existingOtpRecord.otp && existingOtpRecord.otp !== "null") {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(existingOtpRecord.updatedAt).getTime()) / 1000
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
    });

    const hashedOtp = hashPhoneOtp(OTP, scopeKey);
    const expiresAt = new Date(Date.now() + delivery.expiryMinutes * 60 * 1000);

    if (existingOtpRecord) {
      existingOtpRecord.otp = hashedOtp;
      existingOtpRecord.countryCode = parsedPhone.countryCode;
      existingOtpRecord.channel = delivery.channel;
      existingOtpRecord.expiresAt = expiresAt;
      existingOtpRecord.attempts = 0;
      existingOtpRecord.providerMessageId = delivery.providerMessageId;
      existingOtpRecord.isVerified = false;
      await existingOtpRecord.save();
    } else {
      const newUserPhoneNumber = new UserPhoneNumberModel({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
        otp: hashedOtp,
        channel: delivery.channel,
        expiresAt,
        attempts: 0,
        providerMessageId: delivery.providerMessageId,
        isVerified: false,
      });
      await newUserPhoneNumber.save();
    }

    const channelLabel = delivery.channel === "whatsapp" ? "WhatsApp" : "SMS";
    return res.json({
      success: true,
      message: delivery.fallbackUsed
        ? `WhatsApp was unavailable, so OTP was sent via SMS. Check your phone!`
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
    console.error("sendOTPForMobileVerification error:", {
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

// Verify Mobile Number through OTP: Login not required
const verifyMobileNumberThroughOTP = async (req, res) => {
  const { phoneNumber, phoneCountryCode, otp } = req.body;
  try {
    const parsedPhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    const cleanPhone = parsedPhone.nationalNumber || phoneNumber;
    const fullPhone = parsedPhone.fullNumber || `${parsedPhone.countryCode}${cleanPhone}`;
    const scopeKey = `user:${fullPhone}`;

    const user =
      (await UserPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
      })) || (await UserPhoneNumberModel.findOne({ phoneNumber: cleanPhone }));

    if (!user || !user.otp || user.otp === "null") {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or expired OTP. Please request a new OTP.",
      });
    }

    if (user.expiresAt && new Date(user.expiresAt).getTime() < Date.now()) {
      user.otp = "null";
      user.expiresAt = null;
      await user.save();
      return res.status(400).json({
        status: "failed",
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    if ((user.attempts || 0) >= OTP_MAX_VERIFY_ATTEMPTS) {
      return res.status(429).json({
        status: "failed",
        message: "Too many incorrect attempts. Please request a new OTP.",
      });
    }

    const isMatch = verifyHashedPhoneOtp(user.otp, otp, scopeKey);
    if (!isMatch) {
      user.attempts = (user.attempts || 0) + 1;
      const remaining = Math.max(0, OTP_MAX_VERIFY_ATTEMPTS - user.attempts);
      if (remaining === 0) {
        user.otp = "null";
        user.expiresAt = null;
      }
      await user.save();
      return res.status(400).json({
        status: "failed",
        message:
          remaining > 0
            ? `Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
            : "Too many incorrect attempts. Please request a new OTP.",
      });
    }

    // Clear OTP and mark verified
    user.otp = "null";
    user.expiresAt = null;
    user.attempts = 0;
    user.isVerified = true;
    await user.save();

    return res.status(200).json({
      status: "success",
      message:
        "Phone number verification through OTP has been verified successfully!",
      user: {
        phoneNumber: fullPhone,
        countryCode: user.countryCode || parsedPhone.countryCode,
        isVerified: true,
        channel: user.channel || "sms",
      },
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json({
      status: "failed",
      message:
        "Something went wrong in phone number verification through OTP.",
    });
  }
};

// Helper: normalize Indian phone number to 10 digits
const normalizePhoneNumber = (raw) => {
  if (!raw) return "";
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

// Send OTP for phone verification during profile update: Login required
const sendPhoneOTPForProfileUpdate = async (req, res) => {
  const { phoneNumber, phoneCountryCode, channel } = req.body;
  const expenseAppUserId = req.user.expenseAppUserId;

  try {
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
    const scopeKey = `user-profile:${expenseAppUserId}:${fullPhone}`;

    // Enforce 60-second cooldown between OTP requests for the same phone number
    const existingPhoneCheck =
      (await UserPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
      })) || (await UserPhoneNumberModel.findOne({ phoneNumber: cleanPhone }));

    if (existingPhoneCheck && existingPhoneCheck.otp && existingPhoneCheck.otp !== "null") {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(existingPhoneCheck.updatedAt).getTime()) / 1000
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
    });

    const hashedOtp = hashPhoneOtp(OTP, scopeKey);
    const expiresAt = new Date(Date.now() + delivery.expiryMinutes * 60 * 1000);

    if (existingPhoneCheck) {
      existingPhoneCheck.otp = hashedOtp;
      existingPhoneCheck.countryCode = parsedPhone.countryCode;
      existingPhoneCheck.channel = delivery.channel;
      existingPhoneCheck.expiresAt = expiresAt;
      existingPhoneCheck.attempts = 0;
      existingPhoneCheck.providerMessageId = delivery.providerMessageId;
      existingPhoneCheck.isVerified = false;
      existingPhoneCheck.expenseAppUserId = expenseAppUserId;
      await existingPhoneCheck.save();
    } else {
      const newUserPhoneNumber = new UserPhoneNumberModel({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
        otp: hashedOtp,
        channel: delivery.channel,
        expiresAt,
        attempts: 0,
        providerMessageId: delivery.providerMessageId,
        expenseAppUserId: expenseAppUserId,
        isVerified: false,
      });
      await newUserPhoneNumber.save();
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
    console.error("sendPhoneOTPForProfileUpdate error:", {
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

// Verify phone OTP and update user profile: Login required
const verifyPhoneOTPAndUpdateProfile = async (req, res) => {
  const { phoneNumber, phoneCountryCode, otp } = req.body;
  const expenseAppUserId = req.user.expenseAppUserId;

  try {
    if (!phoneNumber || !otp) {
      return res.status(400).json({
        status: "failed",
        message: "Phone number and OTP are required.",
      });
    }

    const parsedPhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    const cleanPhone = parsedPhone.nationalNumber;
    const fullPhone = parsedPhone.fullNumber || cleanPhone;
    const scopeKey = `user-profile:${expenseAppUserId}:${fullPhone}`;

    const phoneRecord =
      (await UserPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
        expenseAppUserId: expenseAppUserId,
      })) ||
      (await UserPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
        expenseAppUserId: expenseAppUserId,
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

    // Check if user exists in regular userModel or GoogleAuthUserModel
    const user = await userModel.findOne({ expenseAppUserId: expenseAppUserId });
    const googleUser = await GoogleAuthUserModel.findOne({ expenseAppUserId: expenseAppUserId });

    if (!user && !googleUser) {
      return res.status(400).json({
        status: "failed",
        message: "User doesn't exist or Unauthorized user.",
      });
    }

    // Update phone number and verification status
    if (user) {
      await userModel.findOneAndUpdate(
        { expenseAppUserId: expenseAppUserId },
        {
          $set: {
            phoneNumber: fullPhone,
            phoneCountryCode: parsedPhone.countryCode || "+91",
            isPhoneVerified: true,
          },
        }
      );
    }

    if (googleUser) {
      await GoogleAuthUserModel.findOneAndUpdate(
        { expenseAppUserId: expenseAppUserId },
        {
          $set: {
            phoneNumber: fullPhone,
            phoneCountryCode: parsedPhone.countryCode || "+91",
            isPhoneVerified: true,
          },
        }
      );
    }

    // Mark phone as verified in UserPhoneNumberModel
    phoneRecord.isVerified = true;
    phoneRecord.otp = "null";
    phoneRecord.expiresAt = null;
    phoneRecord.attempts = 0;
    await phoneRecord.save();

    return res.status(200).json({
      status: "success",
      message: "Phone number verified and updated successfully!",
      phoneNumber: fullPhone,
      phoneCountryCode: parsedPhone.countryCode || "+91",
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json({
      status: "failed",
      message: "Something went wrong in verifying phone number...!",
    });
  }
};

// Send OTP for secondary email verification: Login required
const sendSecondaryEmailOTP = async (req, res) => {
  const { secondaryEmail } = req.body;
  const expenseAppUserId = req.user.expenseAppUserId;

  try {
    if (!secondaryEmail) {
      return res.status(400).json({
        status: "failed",
        message: "Secondary email field required...!",
      });
    }

    // Check if secondary email is same as primary email
    const user = await userModel.findOne({ expenseAppUserId: expenseAppUserId });
    const googleUser = await GoogleAuthUserModel.findOne({ expenseAppUserId: expenseAppUserId });
    const currentUser = user || googleUser;

    if (currentUser && currentUser.email === secondaryEmail) {
      return res.status(400).json({
        status: "failed",
        message: "Secondary email cannot be same as primary email...!",
      });
    }

    // Generate OTP: 6 digit random number
    const OTP = Math.floor(100000 + Math.random() * 900000);

    // Send OTP via email
    try {
      const info = await sendMailThroughBrevo({
        to: secondaryEmail,
        subject: "OTP for Secondary Email Verification - Expense Management System",
        html: OTPVerificationEmail({ name: currentUser?.name || "User", email: secondaryEmail }, OTP, process.env.EMAIL_FROM)
      });
    } catch (error) {
      console.error("OTP verification mail failed to send...! Error:", error);
      return res.status(400).json({
        status: "failed",
        message: "OTP verification mail failed to send...!",
      });
    }

    // Check if user OTP record exists
    const userOTP = await UserOTPModel.findOne({
      expenseAppUserId: expenseAppUserId,
      emailType: "secondary",
    });

    if (userOTP) {
      // Update OTP
      await UserOTPModel.findOneAndUpdate(
        { expenseAppUserId: expenseAppUserId, emailType: "secondary" },
        {
          $set: {
            otp: String(OTP),
            email: secondaryEmail,
          },
        }
      );
    } else {
      // Create new OTP record
      const newUserOTP = new UserOTPModel({
        expenseAppUserId: expenseAppUserId,
        otp: String(OTP),
        email: secondaryEmail,
        emailType: "secondary",
      });
      await newUserOTP.save();
    }

    return res.status(200).json({
      status: "success",
      message: "OTP sent successfully. Please Check Your Email...!",
      secondaryEmail: secondaryEmail,
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json({
      status: "failed",
      message: "Something went wrong in sending OTP for secondary email verification...!",
    });
  }
};

// Verify secondary email OTP and update profile: Login required
const verifySecondaryEmailOTP = async (req, res) => {
  const { secondaryEmail, otp } = req.body;
  const expenseAppUserId = req.user.expenseAppUserId;

  try {
    if (!secondaryEmail || !otp) {
      return res.status(400).json({
        status: "failed",
        message: "Secondary email and OTP are required...!",
      });
    }

    const userOTP = await UserOTPModel.findOne({
      expenseAppUserId: expenseAppUserId,
      email: secondaryEmail,
      emailType: "secondary",
    });

    if (!userOTP) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired OTP...!",
      });
    }

    if (userOTP.otp !== String(otp)) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired OTP...!",
      });
    }

    // Check if user exists
    const user = await userModel.findOne({ expenseAppUserId: expenseAppUserId });
    const googleUser = await GoogleAuthUserModel.findOne({ expenseAppUserId: expenseAppUserId });

    if (!user && !googleUser) {
      return res.status(400).json({
        status: "failed",
        message: "User doesn't exist or Unauthorized user...!",
      });
    }

    // Update secondary email and verification status
    if (user) {
      await userModel.findOneAndUpdate(
        { expenseAppUserId: expenseAppUserId },
        {
          $set: {
            secondaryEmail: secondaryEmail,
            isSecondaryEmailVerified: true,
          },
        }
      );
    }

    if (googleUser) {
      await GoogleAuthUserModel.findOneAndUpdate(
        { expenseAppUserId: expenseAppUserId },
        {
          $set: {
            secondaryEmail: secondaryEmail,
            isSecondaryEmailVerified: true,
          },
        }
      );
    }

    // Delete OTP record
    await UserOTPModel.findOneAndDelete({
      expenseAppUserId: expenseAppUserId,
      emailType: "secondary",
    });

    return res.status(200).json({
      status: "success",
      message: "Secondary email verified and added successfully...!",
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json({
      status: "failed",
      message: "Something went wrong in verifying secondary email...!",
    });
  }
};

// Remove secondary email: Login required
const removeSecondaryEmail = async (req, res) => {
  const expenseAppUserId = req.user.expenseAppUserId;

  try {
    const user = await userModel.findOne({ expenseAppUserId: expenseAppUserId });
    const googleUser = await GoogleAuthUserModel.findOne({ expenseAppUserId: expenseAppUserId });

    if (!user && !googleUser) {
      return res.status(400).json({
        status: "failed",
        message: "User doesn't exist or Unauthorized user...!",
      });
    }

    // Remove secondary email
    if (user) {
      await userModel.findOneAndUpdate(
        { expenseAppUserId: expenseAppUserId },
        {
          $set: {
            secondaryEmail: null,
            isSecondaryEmailVerified: false,
          },
        }
      );
    }

    if (googleUser) {
      await GoogleAuthUserModel.findOneAndUpdate(
        { expenseAppUserId: expenseAppUserId },
        {
          $set: {
            secondaryEmail: null,
            isSecondaryEmailVerified: false,
          },
        }
      );
    }

    return res.status(200).json({
      status: "success",
      message: "Secondary email removed successfully...!",
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json({
      status: "failed",
      message: "Something went wrong in removing secondary email...!",
    });
  }
};

// Refresh Token Controller: No login required (but refresh token required)
const refreshTokenController = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        status: "failed",
        message: "Refresh token is required",
      });
    }

    // Find the refresh token in database
    const tokenDoc = await refreshTokenModel.findOne({
      refreshToken,
      isActive: true,
    });

    if (!tokenDoc) {
      return res.status(401).json({
        status: "failed",
        message: "Invalid or expired refresh token. Please login again.",
        code: "REFRESH_TOKEN_INVALID",
      });
    }

    // Check if refresh token is expired
    if (new Date() > tokenDoc.expiresAt) {
      // Deactivate expired token
      await refreshTokenModel.findOneAndUpdate(
        { refreshToken },
        { $set: { isActive: false } }
      );

      return res.status(401).json({
        status: "failed",
        message: "Refresh token has expired. Please login again.",
        code: "REFRESH_TOKEN_EXPIRED",
      });
    }

    // Verify user exists
    const user =
      (await userModel
        .findOne({ expenseAppUserId: tokenDoc.expenseAppUserId })
        .select("-password")
        .lean()) ||
      (await GoogleAuthUserModel.findOne({ expenseAppUserId: tokenDoc.expenseAppUserId })
        .select("-googleId")
        .lean());

    if (!user) {
      // Deactivate token if user doesn't exist
      await refreshTokenModel.findOneAndUpdate(
        { refreshToken },
        { $set: { isActive: false } }
      );

      return res.status(401).json({
        status: "failed",
        message: "User not found. Please login again.",
        code: "USER_NOT_FOUND",
      });
    }

    // Generate new access token
    const newAccessToken = createToken(user.expenseAppUserId);

    // Optionally, generate a new refresh token (rotate refresh token for security)
    // For now, we'll keep the same refresh token until it expires
    // You can uncomment below to rotate refresh tokens:
    /*
    const newRefreshToken = createRefreshToken();
    await refreshTokenModel.findOneAndUpdate(
      { refreshToken },
      { $set: { isActive: false } }
    );
    await saveRefreshToken(user.expenseAppUserId, newRefreshToken, req);
    */

    return res.status(200).json({
      status: "success",
      message: "Token refreshed successfully",
      accessToken: newAccessToken,
      refreshToken: refreshToken, // Return same refresh token (or new one if rotating)
    });
  } catch (error) {
    console.error("Error refreshing token:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to refresh token. Please login again.",
      code: "REFRESH_TOKEN_ERROR",
    });
  }
};

// PUT /api/v1/users/upi-id — Save or clear optional UPI ID for instant group settlements
const updateUpiId = async (req, res) => {
  try {
    const { isValidUpiId, normalizeUpiId } = require("../utils/upiUtils");
    const rawUpiId = String(req.body?.upiId ?? "").trim();

    let cleanUpiId = "";
    if (rawUpiId) {
      cleanUpiId = normalizeUpiId(rawUpiId);
      if (!isValidUpiId(cleanUpiId)) {
        return res.status(400).json({
          status: "failed",
          message: "Please enter a valid UPI ID (e.g. yourname@okaxis or 9876543210@ybl).",
        });
      }
    }

    const filter = { expenseAppUserId: req.user.expenseAppUserId };
    const [regularRes, googleRes] = await Promise.all([
      userModel.updateOne(filter, { $set: { upiId: cleanUpiId } }),
      GoogleAuthUserModel.updateOne(filter, { $set: { upiId: cleanUpiId } }),
    ]);

    if (!regularRes.matchedCount && !googleRes.matchedCount) {
      return res.status(404).json({
        status: "failed",
        message: "User account not found.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: cleanUpiId
        ? "UPI ID saved! Group members can now pay you via UPI QR."
        : "UPI ID removed from your profile.",
      upiId: cleanUpiId,
    });
  } catch (error) {
    console.error("updateUpiId error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update UPI ID.",
    });
  }
};

// PUT /api/v1/users/currency-preferences — Save display currency & Indian/International numbering
const updateCurrencyPreferences = async (req, res) => {
  try {
    const { isSupportedCurrency } = require("../services/fxRateService");
    const rawCurrency = String(req.body?.preferredCurrency || "INR").trim().toUpperCase();
    const rawFormat = String(req.body?.numberFormat || "indian").trim().toLowerCase();

    if (!isSupportedCurrency(rawCurrency)) {
      return res.status(400).json({
        status: "failed",
        message: "Unsupported display currency.",
      });
    }
    if (rawFormat !== "indian" && rawFormat !== "international") {
      return res.status(400).json({
        status: "failed",
        message: "Number format must be 'indian' or 'international'.",
      });
    }

    const filter = { expenseAppUserId: req.user.expenseAppUserId };
    const [regRes, googleRes] = await Promise.all([
      userModel.updateOne(filter, {
        $set: { preferredCurrency: rawCurrency, numberFormat: rawFormat },
      }),
      GoogleAuthUserModel.updateOne(filter, {
        $set: { preferredCurrency: rawCurrency, numberFormat: rawFormat },
      }),
    ]);

    if (!regRes.matchedCount && !googleRes.matchedCount) {
      return res.status(404).json({ status: "failed", message: "User account not found." });
    }

    return res.status(200).json({
      status: "success",
      message: "Currency & numbering preferences saved!",
      preferredCurrency: rawCurrency,
      numberFormat: rawFormat,
    });
  } catch (error) {
    console.error("updateCurrencyPreferences error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to save currency preferences.",
    });
  }
};

module.exports = {
  registerController,
  verifyEmail,
  loginControllerThroughEmail,
  updateUserProfile,
  updateUpiId,
  updateCurrencyPreferences,
  changePassword,
  sendUserPasswordResetEmail,
  loggedUser,
  resetUserPasswordThroughForgotPassword,
  sendEmailForOTPVerification,
  verifyEmailThroughOTP,
  getPhoneOtpConfigHandler,
  sendOTPForMobileVerification,
  verifyMobileNumberThroughOTP,
  sendPhoneOTPForProfileUpdate,
  verifyPhoneOTPAndUpdateProfile,
  sendSecondaryEmailOTP,
  verifySecondaryEmailOTP,
  removeSecondaryEmail,
  refreshTokenController,
};
