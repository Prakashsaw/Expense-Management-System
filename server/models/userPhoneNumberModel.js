const mongoose = require("mongoose");

const userPhoneNumberSchema = new mongoose.Schema(
  {
    phoneNumber: {
      type: String,
      required: true,
    },
    countryCode: {
      type: String,
      default: "+91",
    },
    otp: {
      type: String,
      required: true,
    },
    channel: {
      type: String,
      enum: ["whatsapp", "sms"],
      default: "sms",
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    providerMessageId: {
      type: String,
      default: null,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    expenseAppUserId: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// This model used for user's phone verification through sending OTP on phone.
const UserPhoneNumberModel = mongoose.model(
  "userphonenumber",
  userPhoneNumberSchema
);

module.exports = UserPhoneNumberModel;
