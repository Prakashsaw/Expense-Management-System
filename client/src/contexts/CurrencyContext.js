import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import axios from "axios";
import { BASE_URL } from "../utils/baseURL";
import {
  SUPPORTED_CURRENCIES,
  setGlobalCurrencyPrefs,
  getGlobalCurrencyPrefs,
} from "../utils/formatters";

const PREFS_STORAGE_KEY = "expensepro_currency_prefs";

const CurrencyContext = createContext({
  preferredCurrency: "INR",
  numberFormat: "indian",
  fxRates: { INR: 1 },
  sourceDate: "",
  isFallback: false,
  loadingRates: false,
  prefsVersion: 0,
  currencies: SUPPORTED_CURRENCIES,
  refreshRates: async () => {},
  updatePreferences: async () => {},
});

const readSavedPrefs = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || "null");
    if (raw) {
      return {
        preferredCurrency: raw.preferredCurrency || "INR",
        numberFormat: raw.numberFormat === "international" ? "international" : "indian",
        fxRates: raw.fxRates || { INR: 1 },
        sourceDate: raw.sourceDate || "",
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    preferredCurrency: "INR",
    numberFormat: "indian",
    fxRates: getGlobalCurrencyPrefs().fxRates,
    sourceDate: "",
  };
};

export const CurrencyProvider = ({ children }) => {
  const initial = readSavedPrefs();
  const [preferredCurrency, setPreferredCurrency] = useState(initial.preferredCurrency);
  const [numberFormat, setNumberFormat] = useState(initial.numberFormat);
  const [fxRates, setFxRates] = useState(initial.fxRates);
  const [sourceDate, setSourceDate] = useState(initial.sourceDate);
  const [isFallback, setIsFallback] = useState(false);
  const [loadingRates, setLoadingRates] = useState(false);
  // Incremented on change so consuming pages immediately re-format values
  const [prefsVersion, setPrefsVersion] = useState(0);

  const persistLocal = useCallback((next) => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshRates = useCallback(async () => {
    try {
      setLoadingRates(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/currency/rates?base=INR`, {
        timeout: 8000,
      });
      if (data?.status === "success" && data.rates) {
        setFxRates(data.rates);
        setSourceDate(data.sourceDate || "");
        setIsFallback(Boolean(data.isFallback));
        setGlobalCurrencyPrefs({ fxRates: data.rates });
        setPrefsVersion((v) => v + 1);
        const current = readSavedPrefs();
        persistLocal({
          ...current,
          fxRates: data.rates,
          sourceDate: data.sourceDate || "",
        });
      }
    } catch {
      setIsFallback(true);
    } finally {
      setLoadingRates(false);
    }
  }, [persistLocal]);

  // Fetch cached daily ECB rates once on mount
  useEffect(() => {
    setGlobalCurrencyPrefs({
      currency: initial.preferredCurrency,
      numberFormat: initial.numberFormat,
      fxRates: initial.fxRates,
    });
    refreshRates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync user's saved currency/numbering preferences from backend when authenticated
  useEffect(() => {
    let token = null;
    try {
      token = JSON.parse(localStorage.getItem("user") || "null")?.token;
    } catch {
      token = null;
    }
    if (!token) return;

    axios
      .get(`${BASE_URL}/api/v1/users/logged-user`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => {
        const u = data?.user;
        if (!u) return;
        const nextCur = u.preferredCurrency || "INR";
        const nextFmt = u.numberFormat === "international" ? "international" : "indian";
        setPreferredCurrency(nextCur);
        setNumberFormat(nextFmt);
        setGlobalCurrencyPrefs({ currency: nextCur, numberFormat: nextFmt });
        setPrefsVersion((v) => v + 1);
        const current = readSavedPrefs();
        persistLocal({
          ...current,
          preferredCurrency: nextCur,
          numberFormat: nextFmt,
        });
      })
      .catch(() => {
        // Keep local prefs if offline or expired
      });
  }, [persistLocal]);

  const updatePreferences = useCallback(
    async ({ preferredCurrency: nextCur, numberFormat: nextFmt }) => {
      const token = (() => {
        try {
          return JSON.parse(localStorage.getItem("user") || "null")?.token;
        } catch {
          return null;
        }
      })();

      if (token) {
        await axios.put(
          `${BASE_URL}/api/v1/users/currency-preferences`,
          { preferredCurrency: nextCur, numberFormat: nextFmt },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }

      setPreferredCurrency(nextCur);
      setNumberFormat(nextFmt);
      setGlobalCurrencyPrefs({ currency: nextCur, numberFormat: nextFmt, fxRates });
      setPrefsVersion((v) => v + 1);
      persistLocal({
        preferredCurrency: nextCur,
        numberFormat: nextFmt,
        fxRates,
        sourceDate,
      });
    },
    [fxRates, sourceDate, persistLocal]
  );

  return (
    <CurrencyContext.Provider
      value={{
        preferredCurrency,
        numberFormat,
        fxRates,
        sourceDate,
        isFallback,
        loadingRates,
        prefsVersion,
        currencies: SUPPORTED_CURRENCIES,
        refreshRates,
        updatePreferences,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => useContext(CurrencyContext);
