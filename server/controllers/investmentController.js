const { customAlphabet } = require("nanoid");
const InvestmentHoldingModel = require("../models/investmentHoldingModel");
const {
  isValidSchemeCode,
  searchSchemes,
  getLatestNav,
  computePortfolioSummary,
  round2,
  round4,
} = require("../services/mfNavService");

const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const nanoid10 = customAlphabet(alphabet, 10);

const sanitizeFolioLast4 = (raw) => String(raw || "").replace(/\D/g, "").slice(-4);

/**
 * GET /api/v1/investments/search?q=parag+parikh
 */
const searchMutualFunds = async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) {
      return res.status(200).json({ status: "success", results: [] });
    }
    const results = await searchSchemes(q);
    return res.status(200).json({ status: "success", results });
  } catch (err) {
    console.error("[InvestmentController] searchMutualFunds error:", err.message);
    return res.status(502).json({
      status: "failed",
      message: "MFapi.in search is temporarily unavailable. Please try again.",
    });
  }
};

/**
 * GET /api/v1/investments/nav/:schemeCode
 */
const getSchemeNavPreview = async (req, res) => {
  try {
    const { schemeCode } = req.params;
    if (!isValidSchemeCode(schemeCode)) {
      return res.status(400).json({ status: "failed", message: "Invalid AMFI scheme code." });
    }
    const info = await getLatestNav(schemeCode);
    return res.status(200).json({ status: "success", navInfo: info });
  } catch (err) {
    return res.status(500).json({ status: "failed", message: err.message });
  }
};

/**
 * GET /api/v1/investments/portfolio?refresh=false
 */
const getPortfolio = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const forceRefresh = req.query.refresh === "true";

    const holdings = await InvestmentHoldingModel.find({ expenseAppUserId: userId })
      .sort({ createdAt: -1 })
      .lean();

    const uniqueCodes = [...new Set(holdings.map((h) => h.schemeCode))];
    const navMap = new Map();

    await Promise.allSettled(
      uniqueCodes.map(async (code) => {
        const info = await getLatestNav(code, { forceRefresh });
        navMap.set(code, info);
      })
    );

    const report = computePortfolioSummary(holdings, navMap);
    return res.status(200).json({
      status: "success",
      ...report,
      refreshedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[InvestmentController] getPortfolio error:", err);
    return res.status(500).json({
      status: "failed",
      message: "Failed to load mutual fund portfolio.",
    });
  }
};

/**
 * POST /api/v1/investments/create
 */
const createHolding = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const {
      schemeCode,
      schemeName,
      fundHouse,
      units,
      investedAmount,
      monthlySip,
      sipDay,
      folioLast4,
      notes,
    } = req.body || {};

    const code = String(schemeCode || "").trim();
    if (!isValidSchemeCode(code)) {
      return res.status(400).json({
        status: "failed",
        message: "Please select a valid Mutual Fund scheme (AMFI code).",
      });
    }

    const parsedUnits = Number(units);
    const parsedInvested = Number(investedAmount);
    const parsedSip = Number(monthlySip || 0);
    if (!Number.isFinite(parsedUnits) || parsedUnits <= 0) {
      return res.status(400).json({ status: "failed", message: "Units must be greater than 0." });
    }
    if (!Number.isFinite(parsedInvested) || parsedInvested < 0) {
      return res.status(400).json({ status: "failed", message: "Invested amount cannot be negative." });
    }
    if (!Number.isFinite(parsedSip) || parsedSip < 0) {
      return res.status(400).json({ status: "failed", message: "Monthly SIP cannot be negative." });
    }

    const parsedSipDay = sipDay ? Number(sipDay) : null;
    if (parsedSipDay !== null && (parsedSipDay < 1 || parsedSipDay > 31)) {
      return res.status(400).json({ status: "failed", message: "SIP day must be 1–31." });
    }

    // Fetch live NAV metadata once on creation so fund name/house are verified & cached
    const navInfo = await getLatestNav(code).catch(() => null);
    const resolvedName = String(schemeName || navInfo?.schemeName || "").trim();
    if (!resolvedName) {
      return res.status(400).json({ status: "failed", message: "Scheme name is required." });
    }

    const created = await InvestmentHoldingModel.create({
      holdingId: nanoid10(),
      expenseAppUserId: userId,
      schemeCode: code,
      schemeName: resolvedName.slice(0, 200),
      fundHouse: String(fundHouse || navInfo?.fundHouse || "").trim().slice(0, 120),
      units: round4(parsedUnits),
      investedAmount: round2(parsedInvested),
      monthlySip: round2(parsedSip),
      sipDay: parsedSipDay,
      folioLast4: sanitizeFolioLast4(folioLast4),
      notes: String(notes || "").trim().slice(0, 300),
    });

    return res.status(201).json({
      status: "success",
      message: "Mutual fund holding added!",
      holding: created,
    });
  } catch (err) {
    console.error("[InvestmentController] createHolding error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to save holding." });
  }
};

/**
 * PUT /api/v1/investments/:holdingId
 */
const updateHolding = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { holdingId } = req.params;
    const holding = await InvestmentHoldingModel.findOne({ holdingId, expenseAppUserId: userId });
    if (!holding) {
      return res.status(404).json({ status: "failed", message: "Holding not found." });
    }

    const { units, investedAmount, monthlySip, sipDay, folioLast4, notes } = req.body || {};
    if (units !== undefined) {
      const u = Number(units);
      if (!Number.isFinite(u) || u <= 0) {
        return res.status(400).json({ status: "failed", message: "Units must be greater than 0." });
      }
      holding.units = round4(u);
    }
    if (investedAmount !== undefined) {
      const inv = Number(investedAmount);
      if (!Number.isFinite(inv) || inv < 0) {
        return res.status(400).json({ status: "failed", message: "Invested amount cannot be negative." });
      }
      holding.investedAmount = round2(inv);
    }
    if (monthlySip !== undefined) {
      const sip = Number(monthlySip || 0);
      if (!Number.isFinite(sip) || sip < 0) {
        return res.status(400).json({ status: "failed", message: "Monthly SIP cannot be negative." });
      }
      holding.monthlySip = round2(sip);
    }
    if (sipDay !== undefined) {
      const d = sipDay ? Number(sipDay) : null;
      if (d !== null && (d < 1 || d > 31)) {
        return res.status(400).json({ status: "failed", message: "SIP day must be 1–31." });
      }
      holding.sipDay = d;
    }
    if (folioLast4 !== undefined) holding.folioLast4 = sanitizeFolioLast4(folioLast4);
    if (notes !== undefined) holding.notes = String(notes).trim().slice(0, 300);

    await holding.save();
    return res.status(200).json({ status: "success", message: "Holding updated!", holding });
  } catch (err) {
    console.error("[InvestmentController] updateHolding error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to update holding." });
  }
};

/**
 * DELETE /api/v1/investments/:holdingId
 */
const deleteHolding = async (req, res) => {
  try {
    const userId = req.user.expenseAppUserId;
    const { holdingId } = req.params;
    const deleted = await InvestmentHoldingModel.findOneAndDelete({
      holdingId,
      expenseAppUserId: userId,
    });
    if (!deleted) {
      return res.status(404).json({ status: "failed", message: "Holding not found." });
    }
    return res.status(200).json({ status: "success", message: "Holding deleted." });
  } catch (err) {
    console.error("[InvestmentController] deleteHolding error:", err);
    return res.status(500).json({ status: "failed", message: "Failed to delete holding." });
  }
};

module.exports = {
  searchMutualFunds,
  getSchemeNavPreview,
  getPortfolio,
  createHolding,
  updateHolding,
  deleteHolding,
};
