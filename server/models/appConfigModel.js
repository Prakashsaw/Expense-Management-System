const mongoose = require("mongoose");

/**
 * Internal server-side config store (never returned directly to clients).
 * Used to persist auto-generated VAPID keys when env vars are not set yet
 * so push subscriptions survive server restarts in local dev or fresh deployments.
 */
const appConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    value: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  { timestamps: true }
);

const AppConfigModel = mongoose.model("app_configs", appConfigSchema);

module.exports = AppConfigModel;
