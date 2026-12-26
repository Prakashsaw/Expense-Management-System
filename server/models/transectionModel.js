const mongoose = require("mongoose");

const transectionSchema = new mongoose.Schema(
  {
    expenseAppUserId: {
      type: String,
      required: true,
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
    },
    amount: {
      type: Number,
      required: [true, "amount is required"],
    },
    type: {
      type: String,
      required: [true, "type is required"],
    },
    category: {
      type: String,
      required: [true, "category is required"],
    },
    refrence: {
      type: String,
    },
    description: {
      type: String,
      required: [true, "description is required"],
    },
    date: {
      type: Date,
      required: [true, "date is required"],
    },
  },
  { timestamps: true }
);

transectionSchema.index({ expenseAppUserId: 1, date: -1 });

const transectionModel = mongoose.model("transections", transectionSchema);
module.exports = transectionModel;
