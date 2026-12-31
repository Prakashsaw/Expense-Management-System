const express = require("express");
const checkUserAuth = require("../middleware/userAuth");
const {
  getAllAccounts,
  createAccount,
  updateAccount,
  setDefaultAccount,
  recordTransfer,
  deleteAccount,
} = require("../controllers/accountController");

const router = express.Router();

// All account & wallet endpoints strictly require authenticated user JWT
router.use(checkUserAuth);

router.get("/all", getAllAccounts);
router.post("/create", createAccount);
router.post("/transfer", recordTransfer);
router.put("/:accountId", updateAccount);
router.patch("/:accountId/set-default", setDefaultAccount);
router.delete("/:accountId", deleteAccount);

module.exports = router;
