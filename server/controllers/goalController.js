const financialGoalModel = require("../models/financialGoalModel");
const { customAlphabet } = require("nanoid");

const alphabet =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const createGoal = async (req, res) => {
  try {
    const { goalName, targetAmount, currentAmount = 0, deadline, category, notes } = req.body;

    if (!goalName || !String(goalName).trim()) {
      return res.status(400).json({ status: "failed", message: "Goal name is required." });
    }
    const target = Number(targetAmount);
    const current = Math.max(0, Number(currentAmount) || 0);
    if (!Number.isFinite(target) || target <= 0) {
      return res.status(400).json({ status: "failed", message: "Target amount must be greater than 0." });
    }

    const nanoid = customAlphabet(alphabet, 10);
    const goal = new financialGoalModel({
      goalId: nanoid(),
      expenseAppUserId: req.user.expenseAppUserId,
      goalName: String(goalName).trim(),
      targetAmount: target,
      currentAmount: current,
      deadline: deadline ? new Date(deadline) : null,
      category: category || "General",
      notes: notes || "",
      isCompleted: current >= target,
      isActive: true,
    });

    await goal.save();
    return res.status(201).json({
      status: "success",
      message: "Savings goal created successfully.",
      goal,
    });
  } catch (error) {
    console.error("createGoal error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to create savings goal." });
  }
};

const getAllGoals = async (req, res) => {
  try {
    const goals = await financialGoalModel
      .find({ expenseAppUserId: req.user.expenseAppUserId, isActive: true })
      .sort({ isCompleted: 1, createdAt: -1 });

    return res.status(200).json({
      status: "success",
      message: "Savings goals fetched successfully.",
      goals,
    });
  } catch (error) {
    console.error("getAllGoals error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to fetch savings goals." });
  }
};

const updateGoal = async (req, res) => {
  try {
    const { goalId } = req.params;
    const { goalName, targetAmount, currentAmount, deadline, category, notes } = req.body;

    const goal = await financialGoalModel.findOne({
      goalId,
      expenseAppUserId: req.user.expenseAppUserId,
      isActive: true,
    });
    if (!goal) {
      return res.status(404).json({ status: "failed", message: "Savings goal not found." });
    }

    if (goalName !== undefined) goal.goalName = String(goalName).trim();
    if (targetAmount !== undefined && Number(targetAmount) > 0) goal.targetAmount = Number(targetAmount);
    if (currentAmount !== undefined && Number(currentAmount) >= 0) goal.currentAmount = Number(currentAmount);
    if (deadline !== undefined) goal.deadline = deadline ? new Date(deadline) : null;
    if (category !== undefined) goal.category = category || "General";
    if (notes !== undefined) goal.notes = notes || "";
    goal.isCompleted = goal.currentAmount >= goal.targetAmount;

    await goal.save();
    return res.status(200).json({
      status: "success",
      message: "Savings goal updated successfully.",
      goal,
    });
  } catch (error) {
    console.error("updateGoal error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to update savings goal." });
  }
};

const contributeToGoal = async (req, res) => {
  try {
    const { goalId } = req.params;
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ status: "failed", message: "Contribution amount must be greater than 0." });
    }

    const goal = await financialGoalModel.findOne({
      goalId,
      expenseAppUserId: req.user.expenseAppUserId,
      isActive: true,
    });
    if (!goal) {
      return res.status(404).json({ status: "failed", message: "Savings goal not found." });
    }

    goal.currentAmount = Number((goal.currentAmount + amount).toFixed(2));
    goal.isCompleted = goal.currentAmount >= goal.targetAmount;
    await goal.save();

    return res.status(200).json({
      status: "success",
      message: goal.isCompleted
        ? "Congratulations! You reached your savings goal!"
        : "Contribution added successfully.",
      goal,
    });
  } catch (error) {
    console.error("contributeToGoal error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to add contribution." });
  }
};

const deleteGoal = async (req, res) => {
  try {
    const { goalId } = req.params;
    const goal = await financialGoalModel.findOneAndUpdate(
      { goalId, expenseAppUserId: req.user.expenseAppUserId, isActive: true },
      { $set: { isActive: false } },
      { new: true }
    );
    if (!goal) {
      return res.status(404).json({ status: "failed", message: "Savings goal not found." });
    }

    return res.status(200).json({
      status: "success",
      message: "Savings goal deleted successfully.",
    });
  } catch (error) {
    console.error("deleteGoal error:", error);
    return res.status(500).json({ status: "failed", message: "Failed to delete savings goal." });
  }
};

module.exports = {
  createGoal,
  getAllGoals,
  updateGoal,
  contributeToGoal,
  deleteGoal,
};
