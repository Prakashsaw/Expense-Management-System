const express = require("express");
const {
  getSupportedCurrencies,
  getLatestRates,
  convertCurrencyAmount,
} = require("../controllers/currencyController");

const router = express.Router();

// Public read-only FX routes (cached 24h in MongoDB — zero secrets)
router.get("/supported", getSupportedCurrencies);
router.get("/rates", getLatestRates);
router.get("/convert", convertCurrencyAmount);

module.exports = router;
