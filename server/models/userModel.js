const mongoose = require("mongoose");

//schema design
const userSchema = new mongoose.Schema(
  {
    expenseAppUserId: {
      type: String,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    phoneNumber: {
      type: String,
      default: "Not Provided",
    },
    phoneCountryCode: {
      type: String,
      default: "+91",
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    secondaryEmail: {
      type: String,
      default: null,
    },
    isSecondaryEmailVerified: {
      type: Boolean,
      default: false,
    },
    address: {
      type: String,
      default: "Not Provided",
    },
    birthDate: {
      type: String,
      default: "Not Provided",
    },
    favouriteSport: {
      type: String,
      default: "Not Provided",
    },
    gender: {
      type: String, // Male or Female
      default: "Not Provided",
    },
    acceptedTerms: {
      type: Boolean,
      default: false,
    },
    acceptedTermsAt: {
      type: Date,
      default: null,
    },
    termsVersion: {
      type: String,
      default: null,
    },
    productUpdatesUnsubscribed: {
      type: Boolean,
      default: false,
    },
    productUpdatesUnsubscribedAt: {
      type: Date,
      default: null,
    },
    upiId: {
      type: String,
      default: "",
      trim: true,
      maxlength: 100,
    },
    preferredCurrency: {
      type: String,
      default: "INR",
      uppercase: true,
      trim: true,
      maxlength: 5,
    },
    numberFormat: {
      type: String,
      enum: ["indian", "international"],
      default: "indian",
    },
    isSuspended: {
      type: Boolean,
      default: false,
      index: true,
    },
    suspendedReason: {
      type: String,
      default: "",
      maxlength: 300,
    },
    suspendedAt: {
      type: Date,
      default: null,
    },
    suspendedBy: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

//export
const userModel = mongoose.model("users", userSchema);
module.exports = userModel;
