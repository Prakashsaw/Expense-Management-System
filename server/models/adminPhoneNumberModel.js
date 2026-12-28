const mongoose = require("mongoose");

const adminPhoneNumberSchema = new mongoose.Schema(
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
    adminId: {
      type: String,
      required: true,
      ref: "admins",
    },
  },
  { timestamps: true }
);

// This model used for admin's phone verification through sending OTP on phone.
const AdminPhoneNumberModel = mongoose.model(
  "adminphonenumbers",
  adminPhoneNumberSchema
);

module.exports = AdminPhoneNumberModel;
