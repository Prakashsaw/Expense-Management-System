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

    // Parse optional phone number with country code (default +91)
    const parsedPhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    if (!parsedPhone.isEmpty && !parsedPhone.isValid) {
      return res.status(400).json({
        status: "failed",
        message: parsedPhone.isIndian
          ? "Please enter a valid 10-digit Indian mobile number."
          : "Please enter a valid phone number (6-15 digits).",
      });
    }

    // Now create and save the user in database
    const newUser = new userModel({
      expenseAppUserId: nanoId,
      name: name,
      email: email,
      phoneNumber: parsedPhone.isEmpty ? "Not Provided" : parsedPhone.fullNumber,
      phoneCountryCode: parsedPhone.countryCode || "+91",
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
      isPhoneVerified: user.isPhoneVerified ?? false,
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
  const { name, email, phoneNumber, address, birthDate, favouriteSport, gender } =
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
      if (String(phoneNumber) !== user.phoneNumber) {
        updateData.phoneNumber = String(phoneNumber);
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
      if (String(phoneNumber) !== googleUser.phoneNumber) {
        updateData.phoneNumber = String(phoneNumber);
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

// Fot OTP Verification through Mobile Number
const sendOTPForMobileVerification = async (req, res) => {
  const { phoneNumber } = req.body;

  try {
    if (!phoneNumber) {
      return res.status(400).json({
        status: "failed",
        message: "Phone number field required...!",
      });
    }

    // Generate OTP: 6 digit random number
    const OTP = Math.floor(100000 + Math.random() * 900000);

    // Now check that user with this mobile number already exist or not
    const user = await UserPhoneNumberModel.findOne({
      phoneNumber: phoneNumber,
    });

    // If user with this mobile number already exist then update the OTP in database
    // and then sent SMS for OTP verification.
    // If user is not created then create the user and save the OTP in database
    // and then sent SMS for OTP verification.
    if (user) {
      // Now send the OTP to user's mobile number
      // const info = await sendSMS(mobileNumber, OTP);
      // const response = await axios.get("https://www.fast2sms.com/dev/bulkV2", {
      //   params: {
      //     authorization: process.env.FAST2SMS_API_KEY,
      //     variables_values: `${OTP}`,
      //     route: "otp",
      //     numbers: Number(phoneNumber),
      //   },
      // });

      const messageData = {
        sender_id: "FSTSMS",
        message: `Your OTP for phone number verification is ${OTP} - Expense Management System.`,
        language: "english",
        route: "q",
        numbers: phoneNumber,
      };

      const response = await axios.post(
        "https://www.fast2sms.com/dev/bulkV2",
        messageData,
        {
          headers: {
            Authorization: process.env.FAST2SMS_API_KEY,
          },
        }
      );

      console.log("SMS Response: ", response);

      const updatedOTP = await UserPhoneNumberModel.findByIdAndUpdate(
        user._id,
        {
          $set: { otp: String(OTP) },
        }
      );

      res.json({
        success: true,
        message:
          "OTP sent successfully. Check your phone and verify with your OTP...!",
      });
    } else {
      // Now send the OTP to user's mobile number
      // const info = await sendSMS(mobileNumber, OTP);
      // const response = await axios.get("https://www.fast2sms.com/dev/bulkV2", {
      //   params: {
      //     authorization: process.env.FAST2SMS_API_KEY,
      //     variables_values: `${OTP}`,
      //     route: "otp",
      //     numbers: Number(phoneNumber),
      //   },
      // });

      const parsedPhone = parsePhoneInput(phoneNumber, req.body.phoneCountryCode || "+91");
      if (!parsedPhone.isIndian) {
        return res.status(400).json({
          status: "failed",
          message: "Fast2SMS currently supports India (+91) numbers only. International OTP will be supported with WhatsApp OTP.",
        });
      }
      if (!parsedPhone.isValid) {
        return res.status(400).json({
          status: "failed",
          message: "Please enter a valid 10-digit Indian mobile number.",
        });
      }
      const cleanPhone = parsedPhone.nationalNumber;
      const fullPhone = parsedPhone.fullNumber;

      if (!process.env.FAST2SMS_API_KEY) {
        return res.status(500).json({
          status: "failed",
          message: "SMS service is not configured on the server (missing FAST2SMS_API_KEY).",
        });
      }

      // Enforce 60-second cooldown between OTP requests for the same phone number
      const existingOtpRecord = await UserPhoneNumberModel.findOne({
        phoneNumber: cleanPhone,
      });
      if (existingOtpRecord && existingOtpRecord.otp && existingOtpRecord.otp !== "null") {
        const elapsedSec = Math.floor((Date.now() - new Date(existingOtpRecord.updatedAt).getTime()) / 1000);
        if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
          const retryAfterSeconds = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
          return res.status(429).json({
            status: "failed",
            message: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
            retryAfterSeconds,
          });
        }
      }

      const messageData = {
        route: "q",
        message: `Your OTP for phone number verification is ${OTP} - Expense Management System.`,
        numbers: cleanPhone,
      };

      const response = await axios.post(
        "https://www.fast2sms.com/dev/bulkV2",
        messageData,
        {
          headers: {
            Authorization: process.env.FAST2SMS_API_KEY,
            "Content-Type": "application/json",
          },
          timeout: 10000,
        }
      );

      if (response.data?.return === false) {
        const providerMsg = Array.isArray(response.data?.message)
          ? response.data.message.join(" ")
          : response.data?.message || "SMS provider rejected the request.";
        return res.status(400).json({
          status: "failed",
          message: providerMsg,
        });
      }

      // Save or update OTP record (timestamps.updatedAt powers cooldown)
      if (existingOtpRecord) {
        existingOtpRecord.otp = String(OTP);
        existingOtpRecord.countryCode = parsedPhone.countryCode;
        existingOtpRecord.isVerified = false;
        await existingOtpRecord.save();
      } else {
        const newUserPhoneNumber = new UserPhoneNumberModel({
          phoneNumber: cleanPhone,
          countryCode: parsedPhone.countryCode,
          otp: String(OTP),
        });
        await newUserPhoneNumber.save();
      }

      return res.json({
        success: true,
        message:
          "OTP sent successfully. Check your phone and verify with your OTP!",
        phoneNumber: fullPhone,
        phoneCountryCode: parsedPhone.countryCode,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      });
    }
  } catch (error) {
    const providerData = error.response?.data;
    const providerMsg = Array.isArray(providerData?.message)
      ? providerData.message.join(" ")
      : providerData?.message;
    console.error("sendOTPForMobileVerification error:", {
      status: error.response?.status,
      data: providerData,
      message: error.message,
    });
    res.status(error.response?.status === 401 ? 502 : 400).json({
      status: "failed",
      message:
        providerMsg ||
        "Failed to send SMS OTP. Please verify your Fast2SMS API key and phone number.",
    });
  }
};

// Verify Mobile Number through OTP: Login not required
const verifyMobileNumberThroughOTP = async (req, res) => {
  const { phoneNumber, phoneCountryCode, otp } = req.body;
  try {
    const parsedPhone = parsePhoneInput(phoneNumber, phoneCountryCode || "+91");
    const user = await UserPhoneNumberModel.findOne({
      phoneNumber: parsedPhone.nationalNumber || phoneNumber,
    });
    if (!user) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired OTP...!",
      });
    }

    if (user.otp !== String(otp)) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or Expired OTP...!",
      });
    }

    // Update the OTP in data base with null and isVerified to true.
    user.otp = "null";
    user.isVerified = true;
    await user.save();

    return res.status(200).json({
      status: "success",
      message:
        "Phone number verification through OTP has been verified successfully...!",
      user,
    });
  } catch (error) {
    console.log(error);
    res.status(400).json({
      status: "failed",
      message:
        "Something went wrong in phone number verification through OTP...!",
    });
  }
};

// Mobile OTP resend cooldown (prevents spamming paid SMS requests)
const OTP_RESEND_COOLDOWN_SECONDS = 60;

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
  const { phoneNumber } = req.body;
  const expenseAppUserId = req.user.expenseAppUserId;

  try {
    if (!phoneNumber) {
      return res.status(400).json({
        status: "failed",
        message: "Phone number is required.",
      });
    }

    const parsedPhone = parsePhoneInput(phoneNumber, req.body.phoneCountryCode || "+91");
    if (!parsedPhone.isIndian) {
      return res.status(400).json({
        status: "failed",
        message: "Fast2SMS currently supports India (+91) numbers only. International OTP will be supported with WhatsApp OTP.",
      });
    }
    if (!parsedPhone.isValid) {
      return res.status(400).json({
        status: "failed",
        message: "Please enter a valid 10-digit Indian mobile number.",
      });
    }
    const cleanPhone = parsedPhone.nationalNumber;
    const fullPhone = parsedPhone.fullNumber;

    if (!process.env.FAST2SMS_API_KEY) {
      return res.status(500).json({
        status: "failed",
        message: "SMS service is not configured on the server (missing FAST2SMS_API_KEY).",
      });
    }

    // Enforce 60-second cooldown between OTP requests for the same phone number
    const existingPhoneCheck = await UserPhoneNumberModel.findOne({
      phoneNumber: cleanPhone,
    });
    if (existingPhoneCheck && existingPhoneCheck.otp && existingPhoneCheck.otp !== "null") {
      const elapsedSec = Math.floor((Date.now() - new Date(existingPhoneCheck.updatedAt).getTime()) / 1000);
      if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
        const retryAfterSeconds = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
        return res.status(429).json({
          status: "failed",
          message: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
          retryAfterSeconds,
        });
      }
    }

    // Generate OTP: 6 digit random number
    const OTP = Math.floor(100000 + Math.random() * 900000);

    // Send OTP via Fast2SMS Quick SMS route (route "q" does not use legacy sender_id/language)
    const messageData = {
      route: "q",
      message: `Your OTP for phone number verification is ${OTP} - Expense Management System.`,
      numbers: cleanPhone,
    };

    const response = await axios.post(
      "https://www.fast2sms.com/dev/bulkV2",
      messageData,
      {
        headers: {
          Authorization: process.env.FAST2SMS_API_KEY,
          "Content-Type": "application/json",
        },
        timeout: 10000,
      }
    );

    if (response.data?.return === false) {
      const providerMsg = Array.isArray(response.data?.message)
        ? response.data.message.join(" ")
        : response.data?.message || "SMS provider rejected the request.";
      console.error("Fast2SMS rejected OTP:", response.data);
      return res.status(400).json({
        status: "failed",
        message: providerMsg,
      });
    }

    // Save/update OTP record only after provider accepts request
    const existingPhone = await UserPhoneNumberModel.findOne({
      phoneNumber: cleanPhone,
    });

    if (existingPhone) {
      existingPhone.otp = String(OTP);
      existingPhone.countryCode = parsedPhone.countryCode;
      existingPhone.isVerified = false;
      existingPhone.expenseAppUserId = expenseAppUserId;
      await existingPhone.save();
    } else {
      const newUserPhoneNumber = new UserPhoneNumberModel({
        phoneNumber: cleanPhone,
        countryCode: parsedPhone.countryCode,
        otp: String(OTP),
        expenseAppUserId: expenseAppUserId,
        isVerified: false,
      });
      await newUserPhoneNumber.save();
    }

    return res.status(200).json({
      status: "success",
      message: "OTP sent successfully. Check your phone and verify with your OTP!",
      phoneNumber: fullPhone,
      phoneCountryCode: parsedPhone.countryCode,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    const providerData = error.response?.data;
    const providerMsg = Array.isArray(providerData?.message)
      ? providerData.message.join(" ")
      : providerData?.message;

    console.error("sendPhoneOTPForProfileUpdate error:", {
      status: error.response?.status,
      data: providerData,
      message: error.message,
    });

    return res.status(error.response?.status === 401 ? 502 : 400).json({
      status: "failed",
      message:
        providerMsg ||
        "Failed to send SMS OTP. Please verify your Fast2SMS API key, wallet balance, and phone number.",
    });
  }
};

// Verify phone OTP and update user profile: Login required
const verifyPhoneOTPAndUpdateProfile = async (req, res) => {
  const { phoneNumber, otp } = req.body;
  const expenseAppUserId = req.user.expenseAppUserId;

  try {
    if (!phoneNumber || !otp) {
      return res.status(400).json({
        status: "failed",
        message: "Phone number and OTP are required.",
      });
    }

    const parsedPhone = parsePhoneInput(phoneNumber, req.body.phoneCountryCode || "+91");
    const cleanPhone = parsedPhone.nationalNumber;
    const fullPhone = parsedPhone.fullNumber || cleanPhone;
    const phoneRecord = await UserPhoneNumberModel.findOne({
      phoneNumber: cleanPhone,
      expenseAppUserId: expenseAppUserId,
    });

    if (!phoneRecord) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or expired OTP.",
      });
    }

    if (phoneRecord.otp !== String(otp)) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid or expired OTP.",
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
    await phoneRecord.save();

    return res.status(200).json({
      status: "success",
      message: "Phone number verified and updated successfully...!",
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

module.exports = {
  registerController,
  verifyEmail,
  loginControllerThroughEmail,
  updateUserProfile,
  changePassword,
  sendUserPasswordResetEmail,
  loggedUser,
  resetUserPasswordThroughForgotPassword,
  sendEmailForOTPVerification,
  verifyEmailThroughOTP,
  sendOTPForMobileVerification,
  verifyMobileNumberThroughOTP,
  sendPhoneOTPForProfileUpdate,
  verifyPhoneOTPAndUpdateProfile,
  sendSecondaryEmailOTP,
  verifySecondaryEmailOTP,
  removeSecondaryEmail,
  refreshTokenController,
};
