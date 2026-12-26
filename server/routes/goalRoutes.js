const express = require("express");
const {
  createGoal,
  getAllGoals,
  updateGoal,
  contributeToGoal,
  deleteGoal,
} = require("../controllers/goalController");
const checkUserAuth = require("../middleware/userAuth");

const router = express.Router();

router.use(checkUserAuth);

router.post("/create", createGoal);
router.get("/all", getAllGoals);
router.put("/:goalId", updateGoal);
router.post("/:goalId/contribute", contributeToGoal);
router.delete("/:goalId", deleteGoal);

module.exports = router;
