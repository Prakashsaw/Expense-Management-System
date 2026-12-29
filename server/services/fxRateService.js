const axios = require("axios");
const FxRateCacheModel = require("../models/fxRateCacheModel");

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (ECB updates once per business day)
const USD_TO_AED_PEG = 3.6725; // Official UAE Central Bank USD peg (ECB omits AED)

const SUPPORTED_CURRENCIES = [
  { code: "INR", symbol: "₹", name: "Indian Rupee", locale: "en-IN" },
  { code: "USD", symbol: "$", name: "US Dollar", locale: "en-US" },
  { code: "EUR", symbol: "€", name: "Euro", locale: "de-DE" },
  { code: "GBP", symbol: "£", name: "British Pound", locale: "en-GB" },
  { code: "AED", symbol: "AED ", name: "UAE Dirham", locale: "en-AE" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", locale: "en-SG" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar", locale: "en-CA" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", locale: "en-AU" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", locale: "ja-JP" },
  { code: "CHF", symbol: "CHF ", name: "Swiss Franc", locale: "de-CH" },
];

const SUPPORTED_CODES = new Set(SUPPORTED_CURRENCIES.map((c) => c.code));

// Safe approximate fallback rates (base INR) used ONLY if both DB cache and Frankfurter are unreachable
const FALLBACK_RATES_FROM_INR = {
  INR: 1,
  USD: 0.0119,
  EUR: 0.011,
  GBP: 0.0094,
  AED: 0.0437,
  SGD: 0.016,
  CAD: 0.0166,
  AUD: 0.0183,
  JPY: 1.82,
  CHF: 0.0105,
};

const normalizeCurrencyCode = (raw, fallback = "INR") => {
  const code = String(raw || "").trim().toUpperCase();
  return SUPPORTED_CODES.has(code) ? code : fallback;
};

const isSupportedCurrency = (raw) =>
  SUPPORTED_CODES.has(String(raw || "").trim().toUpperCase());

/**
 * Ensures every supported currency exists in a normalized rates map (deriving pegged AED from USD if absent).
 */
const completeRatesMap = (base, rawRates = {}) => {
  const out = { [base]: 1 };
  for (const [k, v] of Object.entries(rawRates)) {
    const code = String(k).toUpperCase();
    const num = Number(v);
    if (SUPPORTED_CODES.has(code) && Number.isFinite(num) && num > 0) {
      out[code] = num;
    }
  }
  if (!out.AED && out.USD) {
    out.AED = Math.round(out.USD * USD_TO_AED_PEG * 1000000) / 1000000;
  }
  return out;
};

/**
 * Fetches live daily ECB rates from Frankfurter (100% free, zero API key required)
 * with 24-hour MongoDB caching and graceful fallback.
 */
const getFxRates = async (baseInput = "INR") => {
  const base = normalizeCurrencyCode(baseInput, "INR");

  // 1. Check MongoDB cache first
  let cached = null;
  try {
    cached = await FxRateCacheModel.findOne({ baseCurrency: base }).lean();
    if (
      cached &&
      cached.rates &&
      cached.fetchedAt &&
      Date.now() - new Date(cached.fetchedAt).getTime() < CACHE_TTL_MS
    ) {
      return {
        base,
        rates: completeRatesMap(base, cached.rates),
        sourceDate: cached.sourceDate || "",
        source: "cache (frankfurter-ecb)",
        isFallback: false,
        fetchedAt: cached.fetchedAt,
      };
    }
  } catch {
    // Proceed to live fetch if cache read fails
  }

  // 2. Fetch fresh rates from Frankfurter API (free, no key)
  try {
    const targets = SUPPORTED_CURRENCIES.map((c) => c.code)
      .filter((c) => c !== base && c !== "AED")
      .join(",");

    const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}&to=${encodeURIComponent(targets)}`;
    const response = await axios.get(url, { timeout: 6000 });
    const data = response.data || {};
    const rates = completeRatesMap(base, data.rates || {});
    const sourceDate = String(data.date || new Date().toISOString().slice(0, 10));
    const fetchedAt = new Date();

    try {
      await FxRateCacheModel.findOneAndUpdate(
        { baseCurrency: base },
        {
          $set: {
            baseCurrency: base,
            rates,
            sourceDate,
            source: "frankfurter-ecb",
            fetchedAt,
          },
        },
        { upsert: true }
      );
    } catch {
      // Cache write failure should not block caller
    }

    return {
      base,
      rates,
      sourceDate,
      source: "frankfurter-ecb",
      isFallback: false,
      fetchedAt: fetchedAt.toISOString(),
    };
  } catch (err) {
    console.warn(`Frankfurter FX fetch failed for ${base}:`, err.message);

    // 3. Stale cache is still better than static fallback
    if (cached && cached.rates) {
      return {
        base,
        rates: completeRatesMap(base, cached.rates),
        sourceDate: cached.sourceDate || "",
        source: "stale-cache",
        isFallback: true,
        fetchedAt: cached.fetchedAt,
      };
    }

    // 4. Static mathematical cross-rate fallback derived from INR baseline
    const inrToBase = FALLBACK_RATES_FROM_INR[base] || 1;
    const derived = {};
    for (const c of SUPPORTED_CURRENCIES) {
      derived[c.code] = Math.round(((FALLBACK_RATES_FROM_INR[c.code] || 1) / inrToBase) * 1000000) / 1000000;
    }
    return {
      base,
      rates: derived,
      sourceDate: new Date().toISOString().slice(0, 10),
      source: "fallback-offline",
      isFallback: true,
      fetchedAt: new Date().toISOString(),
    };
  }
};

/**
 * Pure conversion helper using any rates table anchored at `rates.base`.
 */
const convertUsingRates = ({ amount, from, to, base = "INR", rates = {} }) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;

  const fromCode = normalizeCurrencyCode(from, base);
  const toCode = normalizeCurrencyCode(to, base);
  if (fromCode === toCode) return Math.round(num * 100) / 100;

  const fromRate = fromCode === base ? 1 : Number(rates[fromCode]);
  const toRate = toCode === base ? 1 : Number(rates[toCode]);

  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return Math.round(num * 100) / 100;
  }

  const inBase = num / fromRate;
  return Math.round(inBase * toRate * 100) / 100;
};

module.exports = {
  SUPPORTED_CURRENCIES,
  FALLBACK_RATES_FROM_INR,
  normalizeCurrencyCode,
  isSupportedCurrency,
  completeRatesMap,
  getFxRates,
  convertUsingRates,
};
