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
