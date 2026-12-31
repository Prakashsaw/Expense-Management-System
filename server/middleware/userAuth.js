const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const userModel = require("../models/userModel");
const jwt = require("jsonwebtoken");
const { recordUserActivity } = require("../services/activityTrackerService");

const checkUserAuth = async (req, res, next) => {
  const { authorization } = req.headers;

  if (!authorization || !authorization.startsWith("Bearer")) {
    return res.status(401).send({
      status: "failed",
      message: "Unauthorized: No token provided, login again...!",
    });
  }

  try {
    // Extract token from header
    const token = authorization.split(" ")[1];

    // Verify token
    const { expenseAppUserId } = jwt.verify(token, process.env.JWT_SECRETE_KEY);

    // Find user in both collections using $or
    const stdUser = await userModel
      .findOne({ expenseAppUserId })
      .select("-password")
      .lean();
    const user =
      stdUser ||
      (await GoogleAuthUserModel.findOne({ expenseAppUserId })
        .select("-googleId")
        .lean());
    const authProvider = stdUser ? "EMAIL" : "GOOGLE";

    if (!user) {
      return res.status(401).send({
        status: "failed",
        message: "Unauthorized: User not found, login again...!",
      });
    }

    if (user.isSuspended) {
      return res.status(403).send({
        status: "failed",
        code: "ACCOUNT_SUSPENDED",
        message:
          user.suspendedReason
            ? `Your account is temporarily suspended: ${user.suspendedReason}`
            : "Your account is temporarily suspended. Please contact support.",
      });
    }

    // Fire-and-forget throttled DAU telemetry (0 ms latency, max 1 write / 10 min / user)
    recordUserActivity(user.expenseAppUserId, authProvider);

    // Attach user object to request
    req.user = user;
    next();
  } catch (error) {
    console.error("Auth Middleware Error:", error);
    
    // Check if token is expired
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") {
      return res.status(401).send({
        status: "failed",
        message: "Unauthorized: Invalid or expired token, login again...!",
        code: error.name === "TokenExpiredError" ? "TOKEN_EXPIRED" : "TOKEN_INVALID",
        expired: error.name === "TokenExpiredError",
      });
    }
    
    return res.status(401).send({
      status: "failed",
      message: "Unauthorized: Invalid or expired token, login again...!",
      code: "AUTH_ERROR",
    });
  }
};

module.exports = checkUserAuth;
