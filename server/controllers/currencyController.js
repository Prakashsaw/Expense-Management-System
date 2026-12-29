const {
  SUPPORTED_CURRENCIES,
  normalizeCurrencyCode,
  isSupportedCurrency,
  getFxRates,
  convertUsingRates,
} = require("../services/fxRateService");

// GET /api/v1/currency/supported
const getSupportedCurrencies = async (req, res) => {
  return res.status(200).json({
    status: "success",
    currencies: SUPPORTED_CURRENCIES,
  });
};

// GET /api/v1/currency/rates?base=INR
const getLatestRates = async (req, res) => {
  try {
    const base = normalizeCurrencyCode(req.query.base || "INR", "INR");
    const result = await getFxRates(base);
    return res.status(200).json({
      status: "success",
      ...result,
      currencies: SUPPORTED_CURRENCIES,
    });
  } catch (error) {
    console.error("getLatestRates error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch exchange rates.",
    });
  }
};

// GET /api/v1/currency/convert?amount=100&from=USD&to=INR
const convertCurrencyAmount = async (req, res) => {
  try {
    const amount = Number(req.query.amount);
    const from = String(req.query.from || "INR").trim().toUpperCase();
    const to = String(req.query.to || "USD").trim().toUpperCase();

    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({
        status: "failed",
        message: "Amount must be a valid non-negative number.",
      });
    }
    if (!isSupportedCurrency(from) || !isSupportedCurrency(to)) {
      return res.status(400).json({
        status: "failed",
        message: "Unsupported currency code.",
      });
    }

    const rateData = await getFxRates("INR");
    const converted = convertUsingRates({
      amount,
      from,
      to,
      base: "INR",
      rates: rateData.rates,
    });
    const unitRate = convertUsingRates({
      amount: 1,
      from,
      to,
      base: "INR",
      rates: rateData.rates,
    });

    return res.status(200).json({
      status: "success",
      amount,
      from,
      to,
      converted,
      unitRate,
      sourceDate: rateData.sourceDate,
      isFallback: rateData.isFallback,
    });
  } catch (error) {
    console.error("convertCurrencyAmount error:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to convert currency.",
    });
  }
};

module.exports = {
  getSupportedCurrencies,
  getLatestRates,
  convertCurrencyAmount,
};
