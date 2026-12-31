const { getFeatureFlags } = require("../services/featureFlagService");

/**
 * Express middleware that enforces Super Admin Feature Flags at runtime.
 * Returns HTTP 503 FEATURE_DISABLED whenever the specified flag is turned OFF.
 */
const requireFeatureFlag = (flagKey, customMessage) => async (req, res, next) => {
  try {
    const flags = await getFeatureFlags();
    if (flags[flagKey] === false) {
      return res.status(503).json({
        status: "failed",
        code: "FEATURE_DISABLED",
        flag: flagKey,
        message:
          customMessage ||
          "This feature is temporarily disabled by the administrator. Please check back later.",
      });
    }
    return next();
  } catch (err) {
    // Fail open only on transient config read error so valid users aren't locked out
    console.error(`[requireFeatureFlag:${flagKey}] Error:`, err.message);
    return next();
  }
};

module.exports = requireFeatureFlag;
