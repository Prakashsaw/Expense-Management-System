import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Button,
  Tag,
  Empty,
  Spin,
  Popconfirm,
  Tooltip,
  message,
} from "antd";
import {
  SafetyCertificateOutlined,
  SyncOutlined,
  WarningOutlined,
  CopyOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
  PlusOutlined,
  RiseOutlined,
  CalendarOutlined,
  DownOutlined,
  UpOutlined,
  EyeInvisibleOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import moment from "moment";
import Layout from "../../components/Layout/Layout";
import { useApiWithMessage } from "../../hooks/useApi";
import { useCurrency } from "../../contexts/CurrencyContext";
import { formatCurrency } from "../../utils/formatters";
import ForecastsPanel from "./ForecastsPanel";
import FinancialHealthPanel from "./FinancialHealthPanel";
import "./SmartInsights.css";

const DISMISSED_DUP_KEY = "expensepro_ignored_duplicates";

const loadIgnoredIds = () => {
  try {
    const raw = localStorage.getItem(DISMISSED_DUP_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
};

const SmartInsights = () => {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("subscriptions"); // subscriptions | duplicates
  const [subscriptions, setSubscriptions] = useState([]);
  const [duplicates, setDuplicates] = useState([]);
  const [summary, setSummary] = useState({
    scannedTransactions: 0,
    duplicateCount: 0,
    potentialDuplicateAmount: 0,
    subscriptionCount: 0,
    untrackedSubCount: 0,
    priceHikeCount: 0,
    monthlySubTotal: 0,
    annualSubTotal: 0,
  });
  const [scannedAt, setScannedAt] = useState(null);
  const [ignoredDupIds, setIgnoredDupIds] = useState(() => loadIgnoredIds());
  const [expandedSubId, setExpandedSubId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [forecastData, setForecastData] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [sendingPush, setSendingPush] = useState(false);

  const { request } = useApiWithMessage();
  useCurrency();

  const runScan = useCallback(
    async ({ notify = false } = {}) => {
      setLoading(true);
      const [res, fcRes, hsRes] = await Promise.all([
        request(
          { url: "/api/v1/insights/smart-scan", method: "GET", requiresAuth: true },
          { showSuccess: false, showError: true }
        ),
        request(
          { url: "/api/v1/insights/forecast", method: "GET", requiresAuth: true },
          { showSuccess: false, showError: false }
        ),
        request(
          { url: "/api/v1/insights/health-score", method: "GET", requiresAuth: true },
          { showSuccess: false, showError: false }
        ),
      ]);
      setLoading(false);
      if (res.data?.status === "success") {
        setSubscriptions(res.data.subscriptions || []);
        setDuplicates(res.data.duplicates || []);
        setSummary(res.data.summary || {});
        setScannedAt(res.data.scannedAt || new Date().toISOString());
        if (notify) {
          message.success(
            `Scanned ${res.data.summary?.scannedTransactions || 0} transactions & updated score!`
          );
        }
      }
      if (fcRes.data?.status === "success") {
        setForecastData(fcRes.data);
      }
      if (hsRes.data?.status === "success") {
        setHealthData(hsRes.data);
      }
    },
    [request]
  );

  const handleSendForecastPush = async () => {
    setSendingPush(true);
    try {
      const res = await request(
        { url: "/api/v1/insights/notify-forecast", method: "POST", data: {}, requiresAuth: true },
        { showSuccess: false, showError: true }
      );
      if (res.data?.status === "success") {
        if (res.data.sent > 0) message.success(res.data.message);
        else message.info(res.data.message);
      }
    } finally {
      setSendingPush(false);
    }
  };

  useEffect(() => {
    runScan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleDuplicates = useMemo(
    () => duplicates.filter((d) => !ignoredDupIds.includes(d.id)),
    [duplicates, ignoredDupIds]
  );

  const visibleDuplicateTotal = useMemo(
    () =>
      Math.round(
        visibleDuplicates.reduce((sum, d) => sum + (Number(d.amount) || 0), 0) * 100
      ) / 100,
    [visibleDuplicates]
  );

  const handleIgnoreDuplicate = (dupId) => {
    const next = [...new Set([...ignoredDupIds, dupId])];
    setIgnoredDupIds(next);
    try {
      localStorage.setItem(DISMISSED_DUP_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    message.info("Marked as intentional — hidden from duplicates list.");
  };

  const handleDeleteDuplicate = async (transactionId) => {
    setBusyId(`del:${transactionId}`);
    try {
      const res = await request(
        {
          url: `/api/v1/transections/delete-transection/${transactionId}`,
          method: "POST",
          data: {},
          requiresAuth: true,
        },
        { successMessage: "Duplicate transaction deleted!", showError: true }
      );
      if (!res.error) {
        await runScan();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAutomateSubscription = async (sub) => {
    setBusyId(`auto:${sub.id}`);
    try {
      const res = await request(
        {
          url: "/api/v1/recurring/create",
          method: "POST",
          data: {
            title: sub.name,
            amount: sub.latestAmount,
            type: "Expense",
            category: sub.category,
            frequency: sub.frequency,
            startDate: moment.utc(sub.nextExpectedDate).format("YYYY-MM-DD"),
            refrence: sub.name,
            description: `Auto-detected ${sub.frequency.toLowerCase()} subscription`,
            postIfDue: false,
          },
          requiresAuth: true,
        },
        { showSuccess: false, showError: true }
      );
      if (!res.error) {
        message.success(
          `Added "${sub.name}" to Recurring Schedules! Next run: ${moment
            .utc(sub.nextExpectedDate)
            .format("DD MMM YYYY")}`
        );
        await runScan();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Layout>
      <div className="insights-page">
        {/* Header */}
        <div className="insights-header-card">
          <div className="insights-header-copy">
            <h1 className="insights-title">Smart Audit &amp; Subscriptions</h1>
            <p className="insights-subtitle">
              Automatically detects accidental duplicate entries within 48h and repeating
              subscriptions — 100% rule-based on your private ledger with zero external sharing.
            </p>
            {scannedAt && (
              <span className="insights-scanned-meta">
                <SafetyCertificateOutlined style={{ color: "#10b981" }} />
                Scanned {summary.scannedTransactions || 0} transactions &bull; Updated{" "}
                {moment(scannedAt).format("hh:mm A")}
              </span>
            )}
          </div>
          <Button
            type="primary"
            icon={<SyncOutlined spin={loading} />}
            onClick={() => runScan({ notify: true })}
            className="insights-scan-btn"
          >
            Re-Scan Now
          </Button>
        </div>

        {/* KPI Cards */}
        <div className="insights-kpi-grid">
          <div className="insights-kpi-card">
            <div className="insights-kpi-top">
              <span className="insights-kpi-label">Annual Sub Cost</span>
              <span className="insights-kpi-chip blue"><CalendarOutlined /></span>
            </div>
            <div className="insights-kpi-val">
              {formatCurrency(summary.annualSubTotal || 0)}
            </div>
            <span className="insights-kpi-meta">
              {summary.subscriptionCount || 0} repeating detected
            </span>
          </div>

          <div className="insights-kpi-card">
            <div className="insights-kpi-top">
              <span className="insights-kpi-label">Monthly Sub Cost</span>
              <span className="insights-kpi-chip emerald"><SyncOutlined /></span>
            </div>
            <div className="insights-kpi-val positive">
              {formatCurrency(summary.monthlySubTotal || 0)}
            </div>
            <span className="insights-kpi-meta">Normalized per month</span>
          </div>

          <div className="insights-kpi-card">
            <div className="insights-kpi-top">
              <span className="insights-kpi-label">Possible Duplicates</span>
              <span className="insights-kpi-chip rose"><CopyOutlined /></span>
            </div>
            <div
              className={`insights-kpi-val ${
                visibleDuplicates.length > 0 ? "negative" : ""
              }`}
            >
              {visibleDuplicates.length}
            </div>
            <span className="insights-kpi-meta">
              {visibleDuplicates.length > 0
                ? `${formatCurrency(visibleDuplicateTotal)} potential overlap`
                : "No double-entries found"}
            </span>
          </div>

          <div className="insights-kpi-card">
            <div className="insights-kpi-top">
              <span className="insights-kpi-label">Needs Automation</span>
              <span className="insights-kpi-chip amber"><ThunderboltOutlined /></span>
            </div>
            <div className="insights-kpi-val">
              {summary.untrackedSubCount || 0}
            </div>
            <span className="insights-kpi-meta">
              {summary.priceHikeCount > 0
                ? `${summary.priceHikeCount} price hike alert${summary.priceHikeCount > 1 ? "s" : ""}`
                : "All prices steady"}
            </span>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="insights-tabs">
          <button
            type="button"
            className={`insights-tab-btn ${activeTab === "subscriptions" ? "active" : ""}`}
            onClick={() => setActiveTab("subscriptions")}
          >
            <SyncOutlined /> Detected Subscriptions
            <span className="insights-tab-count">{subscriptions.length}</span>
          </button>
          <button
            type="button"
            className={`insights-tab-btn ${activeTab === "duplicates" ? "active" : ""}`}
            onClick={() => setActiveTab("duplicates")}
          >
            <CopyOutlined /> Possible Duplicates
            <span
              className={`insights-tab-count ${
                visibleDuplicates.length > 0 ? "danger" : ""
              }`}
            >
              {visibleDuplicates.length}
            </span>
          </button>
          <button
            type="button"
            className={`insights-tab-btn ${activeTab === "forecasts" ? "active" : ""}`}
            onClick={() => setActiveTab("forecasts")}
          >
            <RiseOutlined /> Forecasts &amp; Spikes
            <span
              className={`insights-tab-count ${
                (forecastData?.summary?.atRiskBudgetCount || 0) +
                  (forecastData?.summary?.anomalyCount || 0) >
                0
                  ? "danger"
                  : ""
              }`}
            >
              {(forecastData?.summary?.atRiskBudgetCount || 0) +
                (forecastData?.summary?.anomalyCount || 0)}
            </span>
          </button>
          <button
            type="button"
            className={`insights-tab-btn ${activeTab === "health" ? "active" : ""}`}
            onClick={() => setActiveTab("health")}
          >
            <SafetyCertificateOutlined /> Health Score
            {healthData && (
              <span className="insights-tab-count">{healthData.totalScore}</span>
            )}
          </button>
        </div>

        {loading ? (
          <div className="insights-loader">
            <Spin size="large" tip="Scanning your transactions..." />
          </div>
        ) : activeTab === "health" ? (
          <FinancialHealthPanel data={healthData} />
        ) : activeTab === "forecasts" ? (
          <ForecastsPanel
            data={forecastData}
            sendingPush={sendingPush}
            onSendPush={handleSendForecastPush}
          />
        ) : activeTab === "subscriptions" ? (
          subscriptions.length === 0 ? (
            <div className="insights-empty-card">
              <Empty
                description="No repeating subscriptions detected yet. Once you have 2+ similar charges on a Weekly, Monthly, Quarterly, or Yearly cadence, they will appear here automatically."
              />
            </div>
          ) : (
            <div className="insights-sub-grid">
              {subscriptions.map((sub) => {
                const isExpanded = expandedSubId === sub.id;
                return (
                  <article key={sub.id} className="insights-sub-card">
                    <div className="insights-sub-top">
                      <div className="insights-sub-titles">
                        <h3>{sub.name}</h3>
                        <span className="insights-sub-cat">{sub.category}</span>
                      </div>
                      <div className="insights-sub-price">
                        <strong>{formatCurrency(sub.latestAmount)}</strong>
                        <span>{formatCurrency(sub.annualCost)}/yr</span>
                      </div>
                    </div>

                    <div className="insights-tag-row">
                      <Tag color="blue" style={{ margin: 0 }}>
                        {sub.frequency} (~{Math.round(sub.avgGapDays)}d)
                      </Tag>
                      <Tag style={{ margin: 0 }}>{sub.occurrences} charges</Tag>
                      {sub.alreadyAutomated && (
                        <Tag color="success" icon={<CheckCircleOutlined />} style={{ margin: 0 }}>
                          Automated
                        </Tag>
                      )}
                      {sub.priceIncreased && (
                        <Tag color="warning" icon={<RiseOutlined />} style={{ margin: 0 }}>
                          +{sub.priceDeltaPct}% Price Hike
                        </Tag>
                      )}
                    </div>

                    <div className="insights-sub-meta">
                      <div>
                        <span>Last Charged</span>
                        <strong>{moment.utc(sub.lastChargedAt).format("DD MMM YYYY")}</strong>
                      </div>
                      <div>
                        <span>Next Expected</span>
                        <strong>{moment.utc(sub.nextExpectedDate).format("DD MMM YYYY")}</strong>
                      </div>
                      <div>
                        <span>Monthly Eq.</span>
                        <strong>{formatCurrency(sub.monthlyCost)}</strong>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="insights-history-list">
                        <span className="insights-history-title">Recent Charges</span>
                        {(sub.history || []).map((h) => (
                          <div key={h.transactionId} className="insights-history-row">
                            <span>{moment.utc(h.date).format("DD MMM YYYY")}</span>
                            <strong>{formatCurrency(h.amount)}</strong>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="insights-sub-actions">
                      <Button
                        size="small"
                        icon={isExpanded ? <UpOutlined /> : <DownOutlined />}
                        onClick={() => setExpandedSubId(isExpanded ? null : sub.id)}
                      >
                        {isExpanded ? "Hide History" : "History"}
                      </Button>

                      {!sub.alreadyAutomated && (
                        <Tooltip title="Create a Recurring Schedule starting on the next expected date (won't double-post past entries)">
                          <Button
                            type="primary"
                            size="small"
                            icon={<PlusOutlined />}
                            loading={busyId === `auto:${sub.id}`}
                            onClick={() => handleAutomateSubscription(sub)}
                          >
                            Automate
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : visibleDuplicates.length === 0 ? (
          <div className="insights-empty-card">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                duplicates.length > 0
                  ? "All flagged entries were reviewed and marked intentional."
                  : "Clean ledger! No accidental duplicate entries found within 48 hours."
              }
            >
              {ignoredDupIds.length > 0 && duplicates.length > 0 && (
                <Button
                  size="small"
                  onClick={() => {
                    setIgnoredDupIds([]);
                    localStorage.removeItem(DISMISSED_DUP_KEY);
                  }}
                >
                  Restore Ignored ({ignoredDupIds.length})
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <div className="insights-dup-list">
            {visibleDuplicates.map((item) => (
              <article key={item.id} className="insights-dup-card">
                <div className="insights-dup-head">
                  <div className="insights-dup-head-left">
                    <Tag
                      color={item.confidence === "high" ? "error" : "warning"}
                      icon={<WarningOutlined />}
                      style={{ margin: 0 }}
                    >
                      {item.confidence === "high" ? "High Match" : "Possible Match"}
                    </Tag>
                    <span className="insights-dup-reason">{item.reason}</span>
                  </div>
                  <strong className="insights-dup-amount">
                    {formatCurrency(item.amount)}
                  </strong>
                </div>

                <div className="insights-dup-compare">
                  <div className="insights-dup-box">
                    <span className="insights-dup-box-label">Original Entry</span>
                    <strong>{item.primary.description || item.primary.category}</strong>
                    <span className="insights-dup-meta">
                      {moment(item.primary.date).format("DD MMM YYYY")} &bull;{" "}
                      {item.primary.category}
                    </span>
                    {item.primary.refrence && (
                      <span className="insights-dup-ref">Ref: {item.primary.refrence}</span>
                    )}
                  </div>

                  <div className="insights-dup-box duplicate">
                    <span className="insights-dup-box-label danger">Flagged Duplicate</span>
                    <strong>{item.duplicate.description || item.duplicate.category}</strong>
                    <span className="insights-dup-meta">
                      {moment(item.duplicate.date).format("DD MMM YYYY")} &bull;{" "}
                      {item.duplicate.category}
                    </span>
                    {item.duplicate.refrence && (
                      <span className="insights-dup-ref">Ref: {item.duplicate.refrence}</span>
                    )}
                  </div>
                </div>

                <div className="insights-dup-actions">
                  <Button
                    size="small"
                    icon={<EyeInvisibleOutlined />}
                    onClick={() => handleIgnoreDuplicate(item.id)}
                  >
                    Keep Both (Ignore)
                  </Button>
                  <Popconfirm
                    title="Delete the flagged duplicate transaction?"
                    description={`Removes the ${formatCurrency(item.duplicate.amount)} entry dated ${moment(
                      item.duplicate.date
                    ).format("DD MMM YYYY")} while keeping the original.`}
                    onConfirm={() => handleDeleteDuplicate(item.duplicate.transactionId)}
                    okText="Delete Duplicate"
                    okButtonProps={{ danger: true }}
                  >
                    <Button
                      size="small"
                      danger
                      type="primary"
                      icon={<DeleteOutlined />}
                      loading={busyId === `del:${item.duplicate.transactionId}`}
                    >
                      Delete Duplicate
                    </Button>
                  </Popconfirm>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default SmartInsights;
