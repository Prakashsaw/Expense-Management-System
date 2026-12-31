const axios = require("axios");
const MfNavCacheModel = require("../models/mfNavCacheModel");

const MFAPI_BASE = "https://api.mfapi.in/mf";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const SCHEME_CODE_RE = /^\d{3,10}$/;

const round2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
const round4 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 10000) / 10000;

const isValidSchemeCode = (code) => SCHEME_CODE_RE.test(String(code || "").trim());

/**
 * Search Indian Mutual Fund schemes via free MFapi.in (no API key required).
 */
const searchSchemes = async (query = "") => {
  const clean = String(query || "")
    .replace(/[^\w\s&.-]/g, "")
    .trim()
    .slice(0, 80);

  if (clean.length < 2) return [];

  const { data } = await axios.get(`${MFAPI_BASE}/search`, {
    params: { q: clean },
    timeout: 7000,
  });

  if (!Array.isArray(data)) return [];
  return data.slice(0, 20).map((item) => ({
    schemeCode: String(item.schemeCode),
    schemeName: String(item.schemeName || "").trim(),
  }));
};

/**
 * Fetches latest NAV for a validated AMFI schemeCode with 24h MongoDB caching
 * and graceful stale-cache fallback if MFapi.in is unreachable.
 */
const getLatestNav = async (schemeCode, { forceRefresh = false } = {}) => {
  const code = String(schemeCode || "").trim();
  if (!isValidSchemeCode(code)) {
    throw new Error("Invalid AMFI scheme code.");
  }

  const cached = await MfNavCacheModel.findOne({ schemeCode: code }).lean();
  const isFresh =
    cached &&
    !forceRefresh &&
    Date.now() - new Date(cached.fetchedAt).getTime() < CACHE_TTL_MS;

  if (isFresh) {
    return {
      schemeCode: cached.schemeCode,
      schemeName: cached.schemeName,
      fundHouse: cached.fundHouse,
      category: cached.category,
      nav: cached.nav,
      navDate: cached.navDate,
      isCached: true,
      isStale: false,
    };
  }

  try {
    const { data } = await axios.get(`${MFAPI_BASE}/${encodeURIComponent(code)}/latest`, {
      timeout: 7000,
    });
    const latestPoint = Array.isArray(data?.data) ? data.data[0] : null;
    const nav = Number(latestPoint?.nav);
    if (!Number.isFinite(nav) || nav <= 0) {
      throw new Error("Invalid NAV returned from MFapi.in");
    }

    const record = {
      schemeCode: code,
      schemeName: String(data?.meta?.scheme_name || cached?.schemeName || "").trim(),
      fundHouse: String(data?.meta?.fund_house || cached?.fundHouse || "").trim(),
      category: String(data?.meta?.scheme_category || cached?.category || "").trim(),
      nav: round4(nav),
      navDate: String(latestPoint?.date || ""),
      fetchedAt: new Date(),
    };

    await MfNavCacheModel.findOneAndUpdate(
      { schemeCode: code },
      { $set: record },
      { upsert: true, new: true }
    );

    return {
      ...record,
      isCached: false,
      isStale: false,
    };
  } catch (err) {
    // Graceful fallback to last cached NAV so portfolio stays readable offline
    if (cached) {
      return {
        schemeCode: cached.schemeCode,
        schemeName: cached.schemeName,
        fundHouse: cached.fundHouse,
        category: cached.category,
        nav: cached.nav,
        navDate: cached.navDate,
        isCached: true,
        isStale: true,
      };
    }
    return {
      schemeCode: code,
      schemeName: "",
      fundHouse: "",
      category: "",
      nav: 0,
      navDate: "",
      isCached: false,
      isStale: true,
      unavailable: true,
    };
  }
};

/**
 * Pure portfolio math: calculates current value, unrealized gain/loss, return %,
 * average buy NAV, allocation %, and monthly SIP commitment.
 */
const computePortfolioSummary = (holdings = [], navMap = new Map()) => {
  let totalInvested = 0;
  let totalCurrentValue = 0;
  let totalMonthlySip = 0;
  let staleCount = 0;

  const enriched = holdings.map((raw) => {
    const h = raw.toObject ? raw.toObject() : { ...raw };
    const navInfo = navMap.get(h.schemeCode) || null;
    const units = Number(h.units) || 0;
    const invested = Number(h.investedAmount) || 0;
    const latestNav = navInfo && navInfo.nav > 0 ? Number(navInfo.nav) : 0;
    const currentValue = latestNav > 0 ? round2(units * latestNav) : round2(invested);
    const gain = round2(currentValue - invested);
    const returnPct = invested > 0 ? round2((gain / invested) * 100) : 0;
    const avgCostNav = units > 0 ? round4(invested / units) : 0;

    if (navInfo?.isStale) staleCount += 1;

    totalInvested += invested;
    totalCurrentValue += currentValue;
    totalMonthlySip += Number(h.monthlySip) || 0;

    return {
      ...h,
      latestNav,
      navDate: navInfo?.navDate || "",
      fundHouse: h.fundHouse || navInfo?.fundHouse || "",
      schemeCategory: navInfo?.category || "",
      isStale: Boolean(navInfo?.isStale),
      navUnavailable: Boolean(navInfo?.unavailable),
      avgCostNav,
      currentValue,
      gain,
      returnPct,
    };
  });

  totalInvested = round2(totalInvested);
  totalCurrentValue = round2(totalCurrentValue);
  const totalGain = round2(totalCurrentValue - totalInvested);
  const totalReturnPct = totalInvested > 0 ? round2((totalGain / totalInvested) * 100) : 0;

  const withAlloc = enriched
    .map((h) => ({
      ...h,
      allocationPct:
        totalCurrentValue > 0 ? round2((h.currentValue / totalCurrentValue) * 100) : 0,
    }))
    .sort((a, b) => b.currentValue - a.currentValue);

  const allocationChart = withAlloc.map((h) => ({
    name: h.schemeName.length > 28 ? `${h.schemeName.slice(0, 26)}…` : h.schemeName,
    fullName: h.schemeName,
    value: h.currentValue,
    allocationPct: h.allocationPct,
  }));

  return {
    holdings: withAlloc,
    allocationChart,
    summary: {
      holdingCount: withAlloc.length,
      totalInvested,
      totalCurrentValue,
      totalGain,
      totalReturnPct,
      totalMonthlySip: round2(totalMonthlySip),
      staleCount,
    },
  };
};

module.exports = {
  isValidSchemeCode,
  searchSchemes,
  getLatestNav,
  computePortfolioSummary,
  round2,
  round4,
};
