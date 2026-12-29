const mongoose = require("mongoose");

/**
 * Caches daily foreign exchange rates fetched from the free Frankfurter (ECB) API
 * so ExpensePro stays blazing fast, offline-resilient, and never hammers external APIs.
 */
const fxRateCacheSchema = new mongoose.Schema(
  {
    baseCurrency: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    rates: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    sourceDate: {
      type: String,
      default: "",
    },
    source: {
      type: String,
      default: "frankfurter-ecb",
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

const FxRateCacheModel = mongoose.model("fx_rate_cache", fxRateCacheSchema);

module.exports = FxRateCacheModel;
