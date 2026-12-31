const express = require("express");
const {
  // Group management
  createGroup,
  getAllGroups,
  getGroupById,
  updateGroup,
  addMembers,
  updateMemberRole,
  removeMember,
  leaveGroup,
  deleteGroup,
  // Expense management
  addExpense,
  getGroupExpenses,
  updateExpense,
  deleteExpense,
  approveExpense,
  // Settlement management
  calculateSettlements,
  generateSettlementUpiQr,
  createSettlement,
  getSettlements,
  updateSettlementStatus,
  deleteSettlement,
  // Dashboard
  getGroupDashboard,
} = require("../controllers/groupController");
const checkUserAuth = require("../middleware/userAuth");
const requireFeatureFlag = require("../middleware/requireFeatureFlag");

const router = express.Router();

// All group routes require user authentication & active Group Expenses feature flag
router.use(checkUserAuth);
router.use(
  requireFeatureFlag(
    "enableGroupExpenses",
    "Group Expenses & UPI Settle-Up is temporarily paused by the administrator."
  )
);

// ==================== GROUP MANAGEMENT ROUTES ====================

// Create a new group
router.post("/create", createGroup);

// Get all groups for the user
router.get("/all", getAllGroups);

// Get group dashboard/summary
router.get("/:groupId/dashboard", getGroupDashboard);

// Get a single group by ID
router.get("/:groupId", getGroupById);

// Update a group
router.put("/:groupId", updateGroup);

// Add members to a group
router.post("/:groupId/members", addMembers);

// Update member role (Owner only)
router.put("/:groupId/members/:memberId/role", updateMemberRole);

// Remove member from group
router.delete("/:groupId/members/:memberId", removeMember);

// Leave group (non-owner)
router.post("/:groupId/leave", leaveGroup);

// Delete a group
router.delete("/:groupId", deleteGroup);

// ==================== EXPENSE MANAGEMENT ROUTES ====================

// Add expense to a group
router.post("/:groupId/expenses", addExpense);

// Get all expenses for a group
router.get("/:groupId/expenses", getGroupExpenses);

// Update an expense
router.put("/expenses/:expenseId", updateExpense);

// Delete an expense
router.delete("/expenses/:expenseId", deleteExpense);

// Approve an expense
router.post("/expenses/:expenseId/approve", approveExpense);

// ==================== SETTLEMENT MANAGEMENT ROUTES ====================

// Calculate settlements (who owes whom)
router.get("/:groupId/settlements/calculate", calculateSettlements);

// Generate local UPI deep-link QR code for instant settlement
router.post("/:groupId/settlements/upi-qr", generateSettlementUpiQr);

// Get all settlements for a group
router.get("/:groupId/settlements", getSettlements);

// Create a settlement
router.post("/:groupId/settlements", createSettlement);

// Update settlement status
router.put("/settlements/:settlementId", updateSettlementStatus);

// Delete settlement
router.delete("/settlements/:settlementId", deleteSettlement);

module.exports = router;
