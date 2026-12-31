const transectionModel = require("../models/transectionModel");
const AccountModel = require("../models/accountModel");
const { checkAndNotifyBudgetAlerts } = require("../services/budgetAlertService");
const moment = require("moment");
const { customAlphabet } = require("nanoid");
const alphabet =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const getAllTransaction = async (req, res) => {
  try {
    const { frequency, selectedDate, type } = req.body;
    const transactions = await transectionModel.find({
      ...(frequency !== "custom"
        ? {
            date: {
              $gt: moment().subtract(Number(frequency), "d").toDate(),
            },
          }
        : {
            date: {
              $gte: selectedDate[0],
              $lte: selectedDate[1],
            },
          }),
      expenseAppUserId: req.user.expenseAppUserId,
      ...(type !== "all" && { type }),
    });
    res
      .status(200)
      .json({
        status: "success.",
        message: "All transactions fetched successfully.",
        transactions: transactions,
      });
  } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({
        status: "failed",
        message: "Failed to fetch transactions.",
        error: error,
      });
  }
};
const getOneTransaction = async (req, res) => {
  const { transactionId } = req.params;
  try {
    const transaction = await transectionModel.findOne({
      transactionId: transactionId,
      expenseAppUserId: req.user.expenseAppUserId, // Ensure user can only access their own transactions
    });
    
    if (!transaction) {
      return res.status(404).json({
        status: "failed",
        message: "Transaction not found or you don't have access to this transaction.",
      });
    }
    
    res
      .status(200)
      .json({
        status: "success",
        message: "Transaction fetched successfully.",
        transaction: transaction,
      });
  } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({
        status: "failed",
        message: "Failed to fetch transaction.",
        error: error,
      });
  }
};
const addTransaction = async (req, res) => {
  const {
    amount,
    type,
    category,
    refrence,
    description,
    date,
    currency,
    originalAmount,
    fxRateAtTx,
    accountId,
  } = req.body;
  try {
    let validAccountId = null;
    if (accountId && typeof accountId === "string" && accountId.trim()) {
      const owned = await AccountModel.findOne({
        accountId: accountId.trim(),
        expenseAppUserId: req.user.expenseAppUserId,
      })
        .select("accountId")
        .lean();
      if (!owned) {
        return res.status(400).json({
          status: "failed",
          message: "Selected account was not found.",
        });
      }
      validAccountId = owned.accountId;
    }

    // Generate a Nano ID for user
    const nanoid = customAlphabet(alphabet, 10); // 10 is the length of the Nano ID
    const nanoId = nanoid();

    const safeCurrency =
      typeof currency === "string" && /^[A-Za-z]{3,5}$/.test(currency.trim())
        ? currency.trim().toUpperCase()
        : "INR";
    const parsedOriginal = Number(originalAmount);
    const parsedRate = Number(fxRateAtTx);

    const newTransection = new transectionModel({
      expenseAppUserId: req.user.expenseAppUserId,
      transactionId: nanoId,
      amount: amount,
      type: type,
      category: category,
      refrence: refrence,
      description: description,
      date: date,
      currency: safeCurrency,
      originalAmount: Number.isFinite(parsedOriginal) && parsedOriginal > 0 ? parsedOriginal : null,
      fxRateAtTx: Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 1,
      accountId: validAccountId,
    });
    await newTransection.save();
    if (String(type).toLowerCase() === "expense") {
      void checkAndNotifyBudgetAlerts({
        expenseAppUserId: req.user.expenseAppUserId,
        category,
        txDate: date,
      });
    }
    res.status(201).send({
      status: "success",
      message: "Transaction created successfully.",
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      status: "failed",
      message: "Failed to create transaction.",
      error: error,
    });
  }
};

const editTransaction = async (req, res) => {
  const {
    amount,
    type,
    category,
    refrence,
    description,
    date,
    currency,
    originalAmount,
    fxRateAtTx,
    accountId,
  } = req.body;
  const { transactionId } = req.params;
  try {
    // Verify transaction belongs to the user before updating
    const transaction = await transectionModel.findOne({
      transactionId: transactionId,
      expenseAppUserId: req.user.expenseAppUserId,
    });
    
    if (!transaction) {
      return res.status(404).json({
        status: "failed",
        message: "Transaction not found or you don't have access to this transaction.",
      });
    }

    const updateFields = {
      amount: amount,
      type: type,
      category: category,
      refrence: refrence,
      description: description,
      date: date,
    };

    if (accountId !== undefined) {
      if (!accountId) {
        updateFields.accountId = null;
      } else if (typeof accountId === "string" && accountId.trim()) {
        const owned = await AccountModel.findOne({
          accountId: accountId.trim(),
          expenseAppUserId: req.user.expenseAppUserId,
        })
          .select("accountId")
          .lean();
        if (!owned) {
          return res.status(400).json({
            status: "failed",
            message: "Selected account was not found.",
          });
        }
        updateFields.accountId = owned.accountId;
      }
    }

    if (typeof currency === "string" && /^[A-Za-z]{3,5}$/.test(currency.trim())) {
      updateFields.currency = currency.trim().toUpperCase();
    }
    const parsedOriginal = Number(originalAmount);
    if (Number.isFinite(parsedOriginal) && parsedOriginal > 0) {
      updateFields.originalAmount = parsedOriginal;
    }
    const parsedRate = Number(fxRateAtTx);
    if (Number.isFinite(parsedRate) && parsedRate > 0) {
      updateFields.fxRateAtTx = parsedRate;
    }
    
    await transectionModel.findOneAndUpdate(
      { 
        transactionId: transactionId,
        expenseAppUserId: req.user.expenseAppUserId, // Ensure user can only update their own transactions
      },
      {
        $set: updateFields,
      }
    );
    if (String(type).toLowerCase() === "expense") {
      void checkAndNotifyBudgetAlerts({
        expenseAppUserId: req.user.expenseAppUserId,
        category,
        txDate: date,
      });
    }
    return res.status(200).send({
      status: "success",
      message: "Transaction updated successfully.",
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      status: "failed",
      message: "Failed to update transaction.",
      error: error,
    });
  }
};
const deleteTransaction = async (req, res) => {
  const { transactionId } = req.params;
  try {
    // Verify transaction belongs to the user before deleting
    const transaction = await transectionModel.findOne({
      transactionId: transactionId,
      expenseAppUserId: req.user.expenseAppUserId,
    });
    
    if (!transaction) {
      return res.status(404).json({
        status: "failed",
        message: "Transaction not found or you don't have access to this transaction.",
      });
    }
    
    await transectionModel.findOneAndDelete({ 
      transactionId: transactionId,
      expenseAppUserId: req.user.expenseAppUserId, // Ensure user can only delete their own transactions
    });
    res
      .status(200)
      .send({
        status: "success",
        message: "Transaction deleted successfully.",
      });
  } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({
        status: "failed",
        message: "Failed to delete transaction.",
        error: error,
      });
  }
};

// Advanced Search for transactions
const advancedSearch = async (req, res) => {
  try {
    const {
      minAmount,
      maxAmount,
      startDate,
      endDate,
      category,
      type,
      description,
      refrence,
      sortBy = "date",
      sortOrder = "desc",
      limit = 100,
      skip = 0,
    } = req.body;

    // Build query object
    const query = {
      expenseAppUserId: req.user.expenseAppUserId,
    };

    // Amount range filter
    if (minAmount !== undefined || maxAmount !== undefined) {
      query.amount = {};
      if (minAmount !== undefined) {
        query.amount.$gte = Number(minAmount);
      }
      if (maxAmount !== undefined) {
        query.amount.$lte = Number(maxAmount);
      }
    }

    // Date range filter
    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        query.date.$gte = new Date(startDate);
      }
      if (endDate) {
        // Set end date to end of day
        const endDateObj = new Date(endDate);
        endDateObj.setHours(23, 59, 59, 999);
        query.date.$lte = endDateObj;
      }
    }

    // Category filter
    if (category && category.trim() !== "") {
      query.category = { $regex: category.trim(), $options: "i" };
    }

    // Type filter
    if (type && type !== "all") {
      query.type = type;
    }

    // Description filter (keyword search)
    if (description && description.trim() !== "") {
      query.description = { $regex: description.trim(), $options: "i" };
    }

    // Reference filter
    if (refrence && refrence.trim() !== "") {
      query.refrence = { $regex: refrence.trim(), $options: "i" };
    }

    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === "asc" ? 1 : -1;

    // Execute query
    const transactions = await transectionModel
      .find(query)
      .sort(sort)
      .limit(Number(limit))
      .skip(Number(skip));

    // Get total count for pagination
    const totalCount = await transectionModel.countDocuments(query);

    res.status(200).json({
      status: "success",
      message: "Advanced search completed successfully.",
      transactions: transactions,
      totalCount: totalCount,
      currentPage: Math.floor(skip / limit) + 1,
      totalPages: Math.ceil(totalCount / limit),
    });
  } catch (error) {
    console.log("Error in advanced search:", error);
    res.status(500).json({
      status: "failed",
      message: "Failed to perform advanced search.",
      error: error.message,
    });
  }
};

// Bulk import transactions from CSV/Excel payload
const bulkImportTransactions = async (req, res) => {
  try {
    const { transactions } = req.body;
    if (!Array.isArray(transactions) || transactions.length === 0) {
      return res.status(400).json({
        status: "failed",
        message: "No transactions provided for import.",
      });
    }

    const nanoid = customAlphabet(alphabet, 10);
    const docs = [];
    let skippedCount = 0;

    transactions.slice(0, 500).forEach((row) => {
      const amount = Number(row.amount);
      const rawType = String(row.type || "").trim().toLowerCase();
      const type = rawType === "income" ? "Income" : rawType === "expense" ? "Expense" : null;
      const category = String(row.category || "").trim();
      const dateObj = row.date ? new Date(row.date) : null;

      if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !type ||
        !category ||
        !dateObj ||
        Number.isNaN(dateObj.getTime())
      ) {
        skippedCount += 1;
        return;
      }

      docs.push({
        expenseAppUserId: req.user.expenseAppUserId,
        transactionId: nanoid(),
        amount,
        type,
        category,
        refrence: String(row.refrence || row.reference || "CSV Import").trim(),
        description: String(row.description || row.refrence || row.reference || category).trim(),
        date: dateObj,
      });
    });

    if (docs.length === 0) {
      return res.status(400).json({
        status: "failed",
        message: "No valid transactions found. Expected columns: date, amount, type, category, reference, description.",
      });
    }

    await transectionModel.insertMany(docs);
    return res.status(201).json({
      status: "success",
      message: `Imported ${docs.length} transaction(s)${skippedCount ? ` (${skippedCount} skipped)` : ""}.`,
      importedCount: docs.length,
      skippedCount,
    });
  } catch (error) {
    console.error("bulkImportTransactions error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to import transactions.",
    });
  }
};

module.exports = {
  getAllTransaction,
  getOneTransaction,
  addTransaction,
  editTransaction,
  deleteTransaction,
  advancedSearch,
  bulkImportTransactions,
};
