const { customAlphabet } = require("nanoid");
const AccountModel = require("../models/accountModel");
const transectionModel = require("../models/transectionModel");
const { computeAccountBalances, round2 } = require("../utils/accountBalanceUtils");

const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const nanoid10 = customAlphabet(alphabet, 10);
const nanoid12 = customAlphabet(alphabet, 12);

const ALLOWED_TYPES = new Set(["bank", "cash", "wallet", "credit_card", "investment", "loan"]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const sanitizeLast4 = (raw) => String(raw || "").replace(/\D/g, "").slice(-4);

/**
 * GET /api/v1/accounts/all
 * Returns all user accounts enriched with live computed balances, Net Worth summary,
 * type breakdown, and the 15 most recent internal transfers.
 */
const getAllAccounts = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const includeArchived = req.query.includeArchived === "true";

    const accountFilter = { expenseAppUserId: userId };
    if (!includeArchived) accountFilter.isArchived = false;

    const [accounts, linkedTransactions] = await Promise.all([
      AccountModel.find(accountFilter).sort({ isDefault: -1, createdAt: 1 }).lean(),
      transectionModel
        .find({
          expenseAppUserId: userId,
          $or: [
            { accountId: { $ne: null } },
            { toAccountId: { $ne: null } },
            { type: "Transfer" },
          ],
        })
        .select("transactionId amount type category refrence description date accountId toAccountId isTransfer")
        .sort({ date: -1, createdAt: -1 })
        .lean(),
    ]);

    const { accounts: enriched, netWorthSummary, typeBreakdown } = computeAccountBalances(
      accounts,
      linkedTransactions
    );

    const nameMap = new Map(enriched.map((a) => [a.accountId, a.name]));
    const recentTransfers = linkedTransactions
      .filter((t) => t.type === "Transfer" || t.isTransfer)
      .slice(0, 15)
      .map((t) => ({
        transactionId: t.transactionId,
        amount: t.amount,
        date: t.date,
        refrence: t.refrence || "",
        description: t.description || "",
        fromAccountId: t.accountId,
        fromAccountName: nameMap.get(t.accountId) || "Account",
        toAccountId: t.toAccountId,
        toAccountName: nameMap.get(t.toAccountId) || "Account",
      }));

    return res.status(200).json({
      status: "success",
      accounts: enriched,
      netWorthSummary,
      typeBreakdown,
      recentTransfers,
    });
  } catch (err) {
    console.error("[AccountController] getAllAccounts error:", err);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load accounts & net worth.",
    });
  }
};

/**
 * POST /api/v1/accounts/create
 */
const createAccount = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const {
      name,
      type,
      institution,
      last4,
      openingBalance,
      creditLimit,
      billingDay,
      dueDay,
      color,
      isDefault,
      notes,
    } = req.body || {};

    const cleanName = String(name || "").trim();
    if (!cleanName || cleanName.length > 80) {
      return res.status(400).json({
        status: "failed",
        message: "Account name is required (max 80 characters).",
      });
    }

    const cleanType = String(type || "bank").toLowerCase();
    if (!ALLOWED_TYPES.has(cleanType)) {
      return res.status(400).json({
        status: "failed",
        message: "Invalid account type.",
      });
    }

    const parsedOpening = Number(openingBalance || 0);
    if (!Number.isFinite(parsedOpening) || parsedOpening < 0) {
      return res.status(400).json({
        status: "failed",
        message: "Opening balance must be a valid non-negative number.",
      });
    }

    const parsedLimit = cleanType === "credit_card" ? Number(creditLimit || 0) : 0;
    if (!Number.isFinite(parsedLimit) || parsedLimit < 0) {
      return res.status(400).json({
        status: "failed",
        message: "Credit limit must be a valid non-negative number.",
      });
    }

    const parsedBillingDay =
      cleanType === "credit_card" && billingDay ? Number(billingDay) : null;
    const parsedDueDay = cleanType === "credit_card" && dueDay ? Number(dueDay) : null;
    if (
      (parsedBillingDay !== null && (parsedBillingDay < 1 || parsedBillingDay > 31)) ||
      (parsedDueDay !== null && (parsedDueDay < 1 || parsedDueDay > 31))
    ) {
      return res.status(400).json({
        status: "failed",
        message: "Billing day and due day must be between 1 and 31.",
      });
    }

    const existingCount = await AccountModel.countDocuments({
      expenseAppUserId: userId,
      isArchived: false,
    });
    const makeDefault = Boolean(isDefault) || existingCount === 0;

    if (makeDefault) {
      await AccountModel.updateMany(
        { expenseAppUserId: userId },
        { $set: { isDefault: false } }
      );
    }

    const newAccount = await AccountModel.create({
      accountId: nanoid10(),
      expenseAppUserId: userId,
      name: cleanName,
      type: cleanType,
      institution: String(institution || "").trim().slice(0, 80),
      last4: sanitizeLast4(last4),
      openingBalance: round2(parsedOpening),
      creditLimit: round2(parsedLimit),
      billingDay: parsedBillingDay,
      dueDay: parsedDueDay,
      color: HEX_COLOR_RE.test(String(color || "")) ? color : "#2563eb",
      isDefault: makeDefault,
      isArchived: false,
      notes: String(notes || "").trim().slice(0, 300),
    });

    return res.status(201).json({
      status: "success",
      message: "Account created successfully!",
      account: newAccount,
    });
  } catch (err) {
    console.error("[AccountController] createAccount error:", err);
    return res.status(500).json({
      status: "failed",
      message: "Failed to create account.",
    });
  }
};

/**
 * PUT /api/v1/accounts/:accountId
 */
const updateAccount = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { accountId } = req.params;
    const account = await AccountModel.findOne({ accountId, expenseAppUserId: userId });

    if (!account) {
      return res.status(404).json({
        status: "failed",
        message: "Account not found.",
      });
    }

    const {
      name,
      type,
      institution,
      last4,
      openingBalance,
      creditLimit,
      billingDay,
      dueDay,
      color,
      isArchived,
      notes,
    } = req.body || {};

    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName || cleanName.length > 80) {
        return res.status(400).json({ status: "failed", message: "Invalid account name." });
      }
      account.name = cleanName;
    }

    if (type !== undefined) {
      const cleanType = String(type).toLowerCase();
      if (!ALLOWED_TYPES.has(cleanType)) {
        return res.status(400).json({ status: "failed", message: "Invalid account type." });
      }
      account.type = cleanType;
    }

    if (institution !== undefined) account.institution = String(institution).trim().slice(0, 80);
    if (last4 !== undefined) account.last4 = sanitizeLast4(last4);

    if (openingBalance !== undefined) {
      const parsed = Number(openingBalance);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return res.status(400).json({ status: "failed", message: "Opening balance cannot be negative." });
      }
      account.openingBalance = round2(parsed);
    }

    if (account.type === "credit_card") {
      if (creditLimit !== undefined) {
        const parsedLimit = Number(creditLimit || 0);
        if (!Number.isFinite(parsedLimit) || parsedLimit < 0) {
          return res.status(400).json({ status: "failed", message: "Credit limit cannot be negative." });
        }
        account.creditLimit = round2(parsedLimit);
      }
      if (billingDay !== undefined) {
        const d = billingDay ? Number(billingDay) : null;
        if (d !== null && (d < 1 || d > 31)) {
          return res.status(400).json({ status: "failed", message: "Billing day must be 1–31." });
        }
        account.billingDay = d;
      }
      if (dueDay !== undefined) {
        const d = dueDay ? Number(dueDay) : null;
        if (d !== null && (d < 1 || d > 31)) {
          return res.status(400).json({ status: "failed", message: "Due day must be 1–31." });
        }
        account.dueDay = d;
      }
    } else {
      account.creditLimit = 0;
      account.billingDay = null;
      account.dueDay = null;
    }

    if (color !== undefined && HEX_COLOR_RE.test(String(color))) {
      account.color = color;
    }
    if (isArchived !== undefined) {
      account.isArchived = Boolean(isArchived);
    }
    if (notes !== undefined) {
      account.notes = String(notes).trim().slice(0, 300);
    }

    await account.save();

    return res.status(200).json({
      status: "success",
      message: "Account updated successfully!",
      account,
    });
  } catch (err) {
    console.error("[AccountController] updateAccount error:", err);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update account.",
    });
  }
};

/**
 * PATCH /api/v1/accounts/:accountId/set-default
 */
const setDefaultAccount = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { accountId } = req.params;

    const target = await AccountModel.findOne({
      accountId,
      expenseAppUserId: userId,
      isArchived: false,
    });
    if (!target) {
      return res.status(404).json({ status: "failed", message: "Active account not found." });
    }

    await AccountModel.updateMany({ expenseAppUserId: userId }, { $set: { isDefault: false } });
    target.isDefault = true;
    await target.save();

    return res.status(200).json({
      status: "success",
      message: `${target.name} set as default account.`,
    });
  } catch (err) {
    console.error("[AccountController] setDefaultAccount error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to set default account." });
  }
};

/**
 * POST /api/v1/accounts/transfer
 * Records an internal Transfer strictly excluded from Income/Expense totals & Budgets.
 */
const recordTransfer = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { fromAccountId, toAccountId, amount, date, refrence, description } = req.body || {};

    if (!fromAccountId || !toAccountId) {
      return res.status(400).json({
        status: "failed",
        message: "Both source and destination accounts are required.",
      });
    }
    if (fromAccountId === toAccountId) {
      return res.status(400).json({
        status: "failed",
        message: "Source and destination accounts must be different.",
      });
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({
        status: "failed",
        message: "Transfer amount must be greater than 0.",
      });
    }

    const [fromAcc, toAcc] = await Promise.all([
      AccountModel.findOne({ accountId: fromAccountId, expenseAppUserId: userId, isArchived: false }).lean(),
      AccountModel.findOne({ accountId: toAccountId, expenseAppUserId: userId, isArchived: false }).lean(),
    ]);

    if (!fromAcc || !toAcc) {
      return res.status(404).json({
        status: "failed",
        message: "One or both accounts were not found or are archived.",
      });
    }

    const txDate = date ? new Date(date) : new Date();
    if (Number.isNaN(txDate.getTime())) {
      return res.status(400).json({ status: "failed", message: "Invalid transfer date." });
    }

    const transfer = await transectionModel.create({
      expenseAppUserId: userId,
      transactionId: nanoid12(),
      amount: round2(parsedAmount),
      type: "Transfer",
      category: "Internal Transfer",
      refrence: String(refrence || `${fromAcc.name} → ${toAcc.name}`).trim().slice(0, 120),
      description: String(description || `Transfer from ${fromAcc.name} to ${toAcc.name}`)
        .trim()
        .slice(0, 300),
      date: txDate,
      accountId: fromAcc.accountId,
      toAccountId: toAcc.accountId,
      isTransfer: true,
      currency: "INR",
    });

    return res.status(201).json({
      status: "success",
      message: `Transferred successfully from ${fromAcc.name} to ${toAcc.name}!`,
      transfer,
    });
  } catch (err) {
    console.error("[AccountController] recordTransfer error:", err);
    return res.status(500).json({
      status: "failed",
      message: "Failed to record internal transfer.",
    });
  }
};

/**
 * DELETE /api/v1/accounts/:accountId
 * If the account has linked transactions, archives it safely so ledger history stays intact
 * (unless query `?mode=archive`). Otherwise permanently removes the empty account.
 */
const deleteAccount = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { accountId } = req.params;

    const account = await AccountModel.findOne({ accountId, expenseAppUserId: userId });
    if (!account) {
      return res.status(404).json({ status: "failed", message: "Account not found." });
    }

    const linkedCount = await transectionModel.countDocuments({
      expenseAppUserId: userId,
      $or: [{ accountId }, { toAccountId: accountId }],
    });

    if (linkedCount > 0 || req.query.mode === "archive") {
      account.isArchived = true;
      account.isDefault = false;
      await account.save();
      return res.status(200).json({
        status: "success",
        archived: true,
        message: `Account archived safely (${linkedCount} linked ledger entries preserved).`,
      });
    }

    await AccountModel.deleteOne({ _id: account._id });
    return res.status(200).json({
      status: "success",
      archived: false,
      message: "Account deleted successfully.",
    });
  } catch (err) {
    console.error("[AccountController] deleteAccount error:", err);
    return res.status(500).json({
      status: "failed",
      message: "Failed to delete account.",
    });
  }
};

module.exports = {
  getAllAccounts,
  createAccount,
  updateAccount,
  setDefaultAccount,
  recordTransfer,
  deleteAccount,
};
