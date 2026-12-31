const express = require("express");
const checkUserAuth = require("../middleware/userAuth");
const {
  getDebtPlan,
  createDebt,
  updateDebt,
  deleteDebt,
  getDebtSchedule,
} = require("../controllers/debtController");

const router = express.Router();

// All debt & EMI planner routes strictly require authenticated user JWT
router.use(checkUserAuth);

router.get("/plan", getDebtPlan);
router.post("/create", createDebt);
router.put("/:debtId", updateDebt);
router.delete("/:debtId", deleteDebt);
router.get("/:debtId/schedule", getDebtSchedule);

module.exports = router;
