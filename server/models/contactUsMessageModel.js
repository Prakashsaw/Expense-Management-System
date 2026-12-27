const mongoose = require("mongoose");

const contactUsMessageSchema = new mongoose.Schema(
  {
    contactUsUserId: { type: String, required: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    message: { type: String, required: true },
    status: {
      type: String,
      enum: ["OPEN", "REPLIED"],
      default: "OPEN",
    },
    replySubject: { type: String, default: "" },
    replyText: { type: String, default: "" },
    repliedAt: { type: Date, default: null },
    repliedBy: {
      adminId: { type: String, default: null },
      name: { type: String, default: null },
      email: { type: String, default: null },
    },
  },
  { timestamps: true }
);

const ContactUsMessageModel = mongoose.model(
  "contactusmessages",
  contactUsMessageSchema
);

module.exports = ContactUsMessageModel;
