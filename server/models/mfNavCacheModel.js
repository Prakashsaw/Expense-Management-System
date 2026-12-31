const mongoose = require("mongoose");

/**
 * 24-hour MongoDB cache for public MFapi.in AMFI Mutual Fund NAV data.
 * Avoids hitting MFapi.in on every page load and provides graceful offline/error fallback.
 */
const mfNavCacheSchema = new mongoose.Schema(
  {
    schemeCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    schemeName: {
      type: String,
      default: "",
    },
    fundHouse: {
      type: String,
      default: "",
    },
    category: {
      type: String,
      default: "",
    },
    nav: {
      type: Number,
      required: true,
    },
    navDate: {
      type: String,
      default: "",
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

const MfNavCacheModel = mongoose.model("mf_nav_caches", mfNavCacheSchema);
module.exports = MfNavCacheModel;
