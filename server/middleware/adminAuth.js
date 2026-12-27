const jwt = require("jsonwebtoken");
const adminModel = require("../models/adminModel");

/**
 * Middleware to authenticate admin requests using a signed JWT.
 * Expects header: Authorization: Bearer <adminToken>
 */
const checkAdminAuth = async (req, res, next) => {
  const { authorization } = req.headers;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      status: "failed",
      message: "Unauthorized: Admin token missing. Please login again.",
    });
  }

  try {
    const token = authorization.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRETE_KEY);

    if (
      !decoded ||
      decoded.purpose === "ADMIN_2FA" ||
      (decoded.role !== "admin" &&
        decoded.role !== "ADMIN" &&
        decoded.role !== "SUPER_ADMIN") ||
      !decoded.adminId
    ) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Invalid admin token.",
      });
    }

    const admin = await adminModel
      .findOne({
        adminId: decoded.adminId,
        isActive: true,
        isRequestApproved: true,
      })
      .select("-adminKey -totpSecretEncrypted -pendingTotpSecretEncrypted -backupCodes")
      .lean();

    if (!admin) {
      return res.status(401).json({
        status: "failed",
        message: "Unauthorized: Admin account not found, inactive, or not approved.",
      });
    }

    // Ensure role reflects current DB value (fallback to "ADMIN" for legacy docs)
    req.admin = {
      ...admin,
      role: admin.role || "ADMIN",
    };
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        status: "failed",
        message: "Admin session expired. Please login again.",
        code: "ADMIN_TOKEN_EXPIRED",
        expired: true,
      });
    }

    return res.status(401).json({
      status: "failed",
      message: "Unauthorized: Invalid admin token.",
      code: "ADMIN_TOKEN_INVALID",
    });
  }
};

/**
 * Middleware to restrict sensitive admin governance actions strictly to SUPER_ADMIN.
 */
const checkSuperAdmin = (req, res, next) => {
  if (!req.admin || req.admin.role !== "SUPER_ADMIN") {
    return res.status(403).json({
      status: "failed",
      message: "Forbidden: Only a Super Admin can perform this action.",
    });
  }
  next();
};

module.exports = checkAdminAuth;
module.exports.checkSuperAdmin = checkSuperAdmin;
