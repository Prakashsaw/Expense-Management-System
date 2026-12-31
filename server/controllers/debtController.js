const { customAlphabet } = require("nanoid");
const DebtModel = require("../models/debtModel");
const {
  runDebtPayoffPlan,
  computeSingleAmortization,
  round2,
} = require("../utils/debtPayoffEngine");

const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const nanoid10 = customAlphabet(alphabet, 10);

const ALLOWED_TYPES = new Set([
  "credit_card",
  "personal_loan",
  "home_loan",
  "car_loan",
  "education_loan",
  "other",
]);

/**
 * GET /api/v1/debts/plan?extraMonthly=0
 * Returns all debts + Snowball vs. Avalanche simulation + comparison chart data.
 */
const getDebtPlan = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const extraMonthly = Math.max(0, Number(req.query.extraMonthly || 0) || 0);
    const debts = await DebtModel.find({ expenseAppUserId: userId })
      .sort({ interestRateAnnual: -1, balance: -1 })
      .lean();

    const plan = runDebtPayoffPlan({ debts, extraMonthly });
    return res.status(200).json({
      status: "success",
      ...plan,
    });
  } catch (err) {
    console.error("[DebtController] getDebtPlan error:", err);
    return res.status(500).json({
      status: "failed",
      message: "Failed to compute debt payoff plan.",
    });
  }
};

/**
 * POST /api/v1/debts/create
 */
const createDebt = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { name, type, balance, interestRateAnnual, minimumPayment, dueDay, notes } =
      req.body || {};

    const cleanName = String(name || "").trim();
    if (!cleanName || cleanName.length > 80) {
      return res.status(400).json({ status: "failed", message: "Debt name is required." });
    }
    const cleanType = String(type || "personal_loan").toLowerCase();
    if (!ALLOWED_TYPES.has(cleanType)) {
      return res.status(400).json({ status: "failed", message: "Invalid debt type." });
    }

    const bal = Number(balance);
    const apr = Number(interestRateAnnual);
    const minPay = Number(minimumPayment);
    if (!Number.isFinite(bal) || bal < 0) {
      return res.status(400).json({ status: "failed", message: "Balance must be 0 or greater." });
    }
    if (!Number.isFinite(apr) || apr < 0 || apr > 100) {
      return res.status(400).json({ status: "failed", message: "APR must be between 0 and 100." });
    }
    if (!Number.isFinite(minPay) || minPay <= 0) {
      return res.status(400).json({ status: "failed", message: "Monthly payment must be > 0." });
    }

    const parsedDue = dueDay ? Number(dueDay) : null;
    if (parsedDue !== null && (parsedDue < 1 || parsedDue > 31)) {
      return res.status(400).json({ status: "failed", message: "Due day must be between 1 and 31." });
    }

    const created = await DebtModel.create({
      debtId: nanoid10(),
      expenseAppUserId: userId,
      name: cleanName,
      type: cleanType,
      balance: round2(bal),
      interestRateAnnual: round2(apr),
      minimumPayment: round2(minPay),
      dueDay: parsedDue,
      notes: String(notes || "").trim().slice(0, 300),
    });

    return res.status(201).json({
      status: "success",
      message: "Debt / EMI added!",
      debt: created,
    });
  } catch (err) {
    console.error("[DebtController] createDebt error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to add debt." });
  }
};

/**
 * PUT /api/v1/debts/:debtId
 */
const updateDebt = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { debtId } = req.params;
    const debt = await DebtModel.findOne({ debtId, expenseAppUserId: userId });
    if (!debt) {
      return res.status(404).json({ status: "failed", message: "Debt not found." });
    }

    const { name, type, balance, interestRateAnnual, minimumPayment, dueDay, notes } =
      req.body || {};

    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName || cleanName.length > 80) {
        return res.status(400).json({ status: "failed", message: "Invalid debt name." });
      }
      debt.name = cleanName;
    }
    if (type !== undefined && ALLOWED_TYPES.has(String(type).toLowerCase())) {
      debt.type = String(type).toLowerCase();
    }
    if (balance !== undefined) {
      const bal = Number(balance);
      if (!Number.isFinite(bal) || bal < 0) {
        return res.status(400).json({ status: "failed", message: "Balance cannot be negative." });
      }
      debt.balance = round2(bal);
    }
    if (interestRateAnnual !== undefined) {
      const apr = Number(interestRateAnnual);
      if (!Number.isFinite(apr) || apr < 0 || apr > 100) {
        return res.status(400).json({ status: "failed", message: "APR must be 0–100." });
      }
      debt.interestRateAnnual = round2(apr);
    }
    if (minimumPayment !== undefined) {
      const minPay = Number(minimumPayment);
      if (!Number.isFinite(minPay) || minPay <= 0) {
        return res.status(400).json({ status: "failed", message: "Monthly payment must be > 0." });
      }
      debt.minimumPayment = round2(minPay);
    }
    if (dueDay !== undefined) {
      const d = dueDay ? Number(dueDay) : null;
      if (d !== null && (d < 1 || d > 31)) {
        return res.status(400).json({ status: "failed", message: "Due day must be 1–31." });
      }
      debt.dueDay = d;
    }
    if (notes !== undefined) debt.notes = String(notes).trim().slice(0, 300);

    await debt.save();
    return res.status(200).json({ status: "success", message: "Debt updated!", debt });
  } catch (err) {
    console.error("[DebtController] updateDebt error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to update debt." });
  }
};

/**
 * DELETE /api/v1/debts/:debtId
 */
const deleteDebt = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { debtId } = req.params;
    const deleted = await DebtModel.findOneAndDelete({ debtId, expenseAppUserId: userId });
    if (!deleted) {
      return res.status(404).json({ status: "failed", message: "Debt not found." });
    }
    return res.status(200).json({ status: "success", message: "Debt deleted." });
  } catch (err) {
    console.error("[DebtController] deleteDebt error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to delete debt." });
  }
};

/**
 * GET /api/v1/debts/:debtId/schedule?extraMonthly=0
 */
const getDebtSchedule = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { debtId } = req.params;
    const extraMonthly = Math.max(0, Number(req.query.extraMonthly || 0) || 0);
    const debt = await DebtModel.findOne({ debtId, expenseAppUserId: userId }).lean();
    if (!debt) {
      return res.status(404).json({ status: "failed", message: "Debt not found." });
    }

    const result = computeSingleAmortization({
      balance: debt.balance,
      interestRateAnnual: debt.interestRateAnnual,
      monthlyPayment: debt.minimumPayment,
      extraMonthly,
    });

    return res.status(200).json({ status: "success", debt, ...result });
  } catch (err) {
    console.error("[DebtController] getDebtSchedule error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to compute amortization schedule." });
  }
};

module.exports = {
  getDebtPlan,
  createDebt,
  updateDebt,
  deleteDebt,
  getDebtSchedule,
};
