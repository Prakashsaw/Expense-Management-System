import React, { useState, useEffect, useMemo } from "react";
import { Select, Button, InputNumber, Tag, message } from "antd";
import {
  GlobalOutlined,
  SwapOutlined,
  CheckOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import { useCurrency } from "../../contexts/CurrencyContext";
import {
  formatCurrency,
  formatCompactCurrency,
  getCurrencyMeta,
} from "../../utils/formatters";
import "./CurrencyPreferencesCard.css";

const { Option } = Select;

const CurrencyPreferencesCard = () => {
  const {
    preferredCurrency,
    numberFormat,
    fxRates,
    sourceDate,
    isFallback,
    loadingRates,
    currencies,
    refreshRates,
    updatePreferences,
  } = useCurrency();

  const [draftCurrency, setDraftCurrency] = useState(preferredCurrency);
  const [draftFormat, setDraftFormat] = useState(numberFormat);
  const [saving, setSaving] = useState(false);

  // Live FX Converter mini-tool
  const [convAmount, setConvAmount] = useState(1000);
  const [convFrom, setConvFrom] = useState("USD");
  const [convTo, setConvTo] = useState("INR");

  useEffect(() => {
    setDraftCurrency(preferredCurrency);
  }, [preferredCurrency]);

  useEffect(() => {
    setDraftFormat(numberFormat);
  }, [numberFormat]);

  const hasChanges =
    draftCurrency !== preferredCurrency || draftFormat !== numberFormat;

  const handleSave = async () => {
    try {
      setSaving(true);
      await updatePreferences({
        preferredCurrency: draftCurrency,
        numberFormat: draftFormat,
      });
      message.success(
        `Display updated to ${draftCurrency} (${
          draftFormat === "indian" ? "Lakhs / Crores" : "K / M / B"
        })!`
      );
    } catch {
      message.error("Failed to save currency preferences.");
    } finally {
      setSaving(false);
    }
  };

  const convertedValue = useMemo(() => {
    const amt = Number(convAmount) || 0;
    const fromRate = convFrom === "INR" ? 1 : Number(fxRates?.[convFrom] || 1);
    const toRate = convTo === "INR" ? 1 : Number(fxRates?.[convTo] || 1);
    if (!fromRate || !toRate) return 0;
    return Math.round((amt / fromRate) * toRate * 100) / 100;
  }, [convAmount, convFrom, convTo, fxRates]);

  const unitRate = useMemo(() => {
    const fromRate = convFrom === "INR" ? 1 : Number(fxRates?.[convFrom] || 1);
    const toRate = convTo === "INR" ? 1 : Number(fxRates?.[convTo] || 1);
    if (!fromRate || !toRate) return 1;
    return toRate / fromRate;
  }, [convFrom, convTo, fxRates]);

  return (
    <section className="fx-prefs-card">
      <div className="fx-prefs-header">
        <div className="fx-prefs-title-group">
          <div className="fx-prefs-icon">
            <GlobalOutlined />
          </div>
          <div>
            <h4>Display Currency &amp; Numbering</h4>
            <p>
              Choose how amounts appear across your Dashboard, Budgets, Goals, and Insights.
              Your saved ledger stays intact in INR.
            </p>
          </div>
        </div>
        <Tag color={isFallback ? "warning" : "success"} style={{ margin: 0 }}>
          {isFallback
            ? "Offline Fallback Rates"
            : sourceDate
            ? `ECB Live • ${sourceDate}`
            : "ECB Free Rates"}
        </Tag>
      </div>

      <div className="fx-prefs-grid">
        <div className="fx-prefs-field">
          <label htmlFor="display-currency-select">Display Currency</label>
          <Select
            id="display-currency-select"
            size="large"
            value={draftCurrency}
            onChange={setDraftCurrency}
            style={{ width: "100%" }}
          >
            {currencies.map((c) => (
              <Option key={c.code} value={c.code}>
                {c.code} — {c.name} ({c.symbol.trim()})
              </Option>
            ))}
          </Select>
        </div>

        <div className="fx-prefs-field">
          <label>Numbering System</label>
          <div className="fx-format-toggle" role="radiogroup" aria-label="Numbering system">
            <button
              type="button"
              className={`fx-format-btn ${draftFormat === "indian" ? "active" : ""}`}
              onClick={() => setDraftFormat("indian")}
            >
              <strong>Indian</strong>
              <span>Lakhs / Crores</span>
            </button>
            <button
              type="button"
              className={`fx-format-btn ${draftFormat === "international" ? "active" : ""}`}
              onClick={() => setDraftFormat("international")}
            >
              <strong>International</strong>
              <span>K / M / B</span>
            </button>
          </div>
        </div>
      </div>

      <div className="fx-preview-bar">
        <span className="fx-preview-label">Live Preview (₹12,34,567 ledger value):</span>
        <div className="fx-preview-values">
          <strong>
            {formatCurrency(1234567, {
              currency: draftCurrency,
              numberFormat: draftFormat,
            })}
          </strong>
          <Tag color="blue" style={{ margin: 0 }}>
            Compact:{" "}
            {formatCompactCurrency(1234567, {
              currency: draftCurrency,
              numberFormat: draftFormat,
            })}
          </Tag>
        </div>
      </div>

      <div className="fx-prefs-actions">
        <Button
          icon={<SyncOutlined spin={loadingRates} />}
          onClick={refreshRates}
          size="middle"
        >
          Refresh FX Rates
        </Button>
        <Button
          type="primary"
          icon={<CheckOutlined />}
          loading={saving}
          disabled={!hasChanges}
          onClick={handleSave}
        >
          Save Preferences
        </Button>
      </div>

      {/* Built-in Free FX Converter */}
      <div className="fx-converter-box">
        <div className="fx-converter-head">
          <strong>Quick Currency Converter</strong>
          <span>
            1 {convFrom} = {unitRate.toFixed(convTo === "JPY" ? 2 : 4)} {convTo}
          </span>
        </div>

        <div className="fx-converter-row">
          <InputNumber
            className="fx-converter-amount"
            min={0}
            value={convAmount}
            onChange={(v) => setConvAmount(v ?? 0)}
            size="large"
            style={{ width: "100%" }}
            placeholder="Amount"
          />

          <Select
            value={convFrom}
            onChange={setConvFrom}
            size="large"
            style={{ width: "100%" }}
          >
            {currencies.map((c) => (
              <Option key={c.code} value={c.code}>
                {c.code}
              </Option>
            ))}
          </Select>

          <Button
            icon={<SwapOutlined />}
            size="large"
            aria-label="Swap currencies"
            className="fx-swap-btn"
            onClick={() => {
              setConvFrom(convTo);
              setConvTo(convFrom);
            }}
          />

          <Select
            value={convTo}
            onChange={setConvTo}
            size="large"
            style={{ width: "100%" }}
          >
            {currencies.map((c) => (
              <Option key={c.code} value={c.code}>
                {c.code}
              </Option>
            ))}
          </Select>
        </div>

        <div className="fx-converter-result">
          <span>
            {getCurrencyMeta(convFrom).symbol}
            {Number(convAmount || 0).toLocaleString()} {convFrom} =
          </span>
          <strong>
            {formatCurrency(convertedValue, {
              currency: convTo,
              numberFormat: draftFormat,
              raw: true,
              decimals: convTo !== "JPY",
            })}
          </strong>
        </div>
      </div>
    </section>
  );
};

export default CurrencyPreferencesCard;
