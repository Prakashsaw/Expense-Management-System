import React from "react";
import { Button, Empty, Progress, Tag } from "antd";
import {
  BellOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  FireOutlined,
  RiseOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from "recharts";
import moment from "moment";
import { useTheme } from "../../contexts/ThemeContext";
import { useCurrency } from "../../contexts/CurrencyContext";
import { formatCurrency, formatCompactCurrency } from "../../utils/formatters";
import "./ForecastsPanel.css";

const STATUS_META = {
  exceeded: { label: "Exceeded", color: "error", bar: "#ef4444" },
  at_risk: { label: "At Risk", color: "warning", bar: "#f59e0b" },
  watch: { label: "Watch", color: "processing", bar: "#3b82f6" },
  on_track: { label: "On Track", color: "success", bar: "#10b981" },
};

const ForecastsPanel = ({ data, sendingPush, onSendPush }) => {
  const { isDark } = useTheme();
  useCurrency();

  const budgetForecasts = data?.budgetForecasts || [];
  const cashflow = data?.cashflowForecast || {};
  const horizon30 = cashflow.horizon30 || {};
  const horizon90 = cashflow.horizon90 || {};
  const monthlySeries = cashflow.monthlySeries || [];
  const anomalies = data?.anomalies || [];

  const axisColor = isDark ? "#cbd5e1" : "#475569";
  const gridColor = isDark ? "rgba(148, 163, 184, 0.14)" : "#e2e8f0";

  const renderBurnMessage = (b) => {
    if (b.status === "exceeded") {
      return `Exceeded by ${formatCurrency(Math.abs(b.remaining))}. Spending rate is ${formatCurrency(
        b.dailyBurnRate
      )}/day.`;
    }
    if (b.status === "at_risk" && b.daysUntilExceeded !== null) {
      return `At ${formatCurrency(b.dailyBurnRate)}/day, you'll exceed your ${
        b.category
      } budget in ${b.daysUntilExceeded} day${b.daysUntilExceeded === 1 ? "" : "s"} (est. ${formatCurrency(
        b.projectedSpend
      )}).`;
    }
    if (b.status === "watch") {
      return `Pace projects ${b.projectedPct.toFixed(0)}% used (${formatCurrency(
        b.projectedSpend
      )}). Keep daily spend under ${formatCurrency(b.safeDailyAllowance)}/day.`;
    }
    return `Healthy pace — projected ${formatCurrency(b.projectedSpend)} of ${formatCurrency(
      b.budgetAmount
    )} (${b.remainingDays} days left).`;
  };

  return (
    <div className="fc-wrap">
      {/* 1. 30-Day & 90-Day Projected Cashflow */}
      <div className="fc-panel">
        <div className="fc-panel-head">
          <div>
            <h3>30-Day &amp; 90-Day Cashflow Forecast</h3>
            <span className="fc-panel-sub">
              Pure math combining your 90-day weighted pace, active recurring rules &amp; unpaid bill reminders
            </span>
          </div>
          <Button
            icon={<BellOutlined />}
            loading={sendingPush}
            onClick={onSendPush}
          >
            Send Push Alert
          </Button>
        </div>

        <div className="fc-horizon-grid">
          <div className="fc-horizon-card">
            <div className="fc-horizon-top">
              <strong>Next 30 Days</strong>
              <Tag color={horizon30.projectedNet >= 0 ? "success" : "error"} style={{ margin: 0 }}>
                {horizon30.projectedNet >= 0 ? "Projected Surplus" : "Projected Deficit"}
              </Tag>
            </div>
            <div className={`fc-horizon-net ${horizon30.projectedNet >= 0 ? "pos" : "neg"}`}>
              {horizon30.projectedNet >= 0 ? "+" : ""}
              {formatCurrency(horizon30.projectedNet || 0)}
            </div>
            <div className="fc-horizon-stats">
              <div className="fc-hstat">
                <span>Est. Income</span>
                <strong>{formatCurrency(horizon30.projectedIncome || 0)}</strong>
              </div>
              <div className="fc-hstat">
                <span>Est. Expense</span>
                <strong>{formatCurrency(horizon30.projectedExpense || 0)}</strong>
              </div>
              <div className="fc-hstat">
                <span>Due Bills</span>
                <strong>{formatCurrency(horizon30.scheduledBills || 0)}</strong>
              </div>
            </div>
          </div>

          <div className="fc-horizon-card">
            <div className="fc-horizon-top">
              <strong>Next 90 Days</strong>
              <Tag color={horizon90.projectedNet >= 0 ? "success" : "error"} style={{ margin: 0 }}>
                {horizon90.projectedNet >= 0 ? "Projected Surplus" : "Projected Deficit"}
              </Tag>
            </div>
            <div className={`fc-horizon-net ${horizon90.projectedNet >= 0 ? "pos" : "neg"}`}>
              {horizon90.projectedNet >= 0 ? "+" : ""}
              {formatCurrency(horizon90.projectedNet || 0)}
            </div>
            <div className="fc-horizon-stats">
              <div className="fc-hstat">
                <span>Est. Income</span>
                <strong>{formatCurrency(horizon90.projectedIncome || 0)}</strong>
              </div>
              <div className="fc-hstat">
                <span>Est. Expense</span>
                <strong>{formatCurrency(horizon90.projectedExpense || 0)}</strong>
              </div>
              <div className="fc-hstat">
                <span>Due Bills</span>
                <strong>{formatCurrency(horizon90.scheduledBills || 0)}</strong>
              </div>
            </div>
          </div>
        </div>

        {monthlySeries.length > 0 && (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => formatCompactCurrency(v)}
              />
              <RechartsTooltip
                cursor={{
                  fill: isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.04)",
                }}
                formatter={(val) => formatCurrency(val)}
                labelStyle={{
                  color: isDark ? "#f8fafc" : "#0f172a",
                  fontWeight: 700,
                  marginBottom: 4,
                }}
                itemStyle={{ fontWeight: 600 }}
                contentStyle={{
                  background: isDark ? "#1e293b" : "#ffffff",
                  borderColor: isDark ? "#475569" : "#e2e8f0",
                  borderRadius: 10,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Income" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={42} />
              <Bar dataKey="Expense" fill="#ef4444" radius={[5, 5, 0, 0]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* 2. Budget Burn-Rate Forecasting */}
      <div className="fc-panel">
        <div className="fc-panel-head">
          <div>
            <h3>Budget Burn-Rate Forecast</h3>
            <span className="fc-panel-sub">
              Predicts when active budgets will run out based on your current daily pace
            </span>
          </div>
          <Tag color="blue" icon={<FireOutlined />} style={{ margin: 0 }}>
            {budgetForecasts.length} Active Budget{budgetForecasts.length === 1 ? "" : "s"}
          </Tag>
        </div>

        {budgetForecasts.length === 0 ? (
          <Empty
            description="No active budgets overlapping today. Add a Monthly budget to see daily burn-rate predictions!"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <div className="fc-burn-grid">
            {budgetForecasts.map((b) => {
              const meta = STATUS_META[b.status] || STATUS_META.on_track;
              return (
                <div key={b.budgetId} className={`fc-burn-card ${b.status}`}>
                  <div className="fc-burn-top">
                    <div>
                      <h4>{b.category}</h4>
                      <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                        {b.period} • Day {b.elapsedDays} of {b.totalDays}
                      </span>
                    </div>
                    <Tag
                      color={meta.color}
                      icon={
                        b.status === "on_track" ? <CheckCircleOutlined /> : <WarningOutlined />
                      }
                      style={{ margin: 0 }}
                    >
                      {meta.label}
                    </Tag>
                  </div>

                  <Progress
                    percent={Math.min(b.pctUsed, 100)}
                    strokeColor={meta.bar}
                    size="small"
                    format={() => `${b.pctUsed.toFixed(0)}%`}
                  />

                  <div className="fc-burn-msg">{renderBurnMessage(b)}</div>

                  <div className="fc-burn-metrics">
                    <div className="fc-hstat">
                      <span>Burn / Day</span>
                      <strong>{formatCurrency(b.dailyBurnRate)}</strong>
                    </div>
                    <div className="fc-hstat">
                      <span>Safe / Day</span>
                      <strong>{formatCurrency(b.safeDailyAllowance)}</strong>
                    </div>
                    <div className="fc-hstat">
                      <span>Est. Total</span>
                      <strong>{formatCurrency(b.projectedSpend)}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Spending Spike & Z-Score Anomalies */}
      <div className="fc-panel">
        <div className="fc-panel-head">
          <div>
            <h3>Spending Spike &amp; Anomaly Alerts</h3>
            <span className="fc-panel-sub">
              Flags categories spiking ≥40% above your 3-month baseline (Z-score) &amp; unusual single expenses
            </span>
          </div>
          <Tag
            color={anomalies.length > 0 ? "warning" : "success"}
            icon={anomalies.length > 0 ? <ThunderboltOutlined /> : <CheckCircleOutlined />}
            style={{ margin: 0 }}
          >
            {anomalies.length > 0
              ? `${anomalies.length} Alert${anomalies.length === 1 ? "" : "s"}`
              : "All Clear"}
          </Tag>
        </div>

        {anomalies.length === 0 ? (
          <Empty
            description="No unusual spending spikes detected compared to your trailing 3-month history!"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <div className="fc-anomaly-grid">
            {anomalies.map((a) => (
              <div key={a.id} className={`fc-anomaly-card ${a.severity}`}>
                <div className="fc-anomaly-top">
                  <h4>
                    {a.kind === "single_outlier" ? a.refrence || a.category : a.category}
                  </h4>
                  <Tag color={a.severity === "high" ? "error" : "warning"} style={{ margin: 0 }}>
                    {a.kind === "single_outlier" ? "Large Outlier" : "Category Spike"}
                  </Tag>
                </div>

                <div className="fc-anomaly-mult">
                  <RiseOutlined style={{ fontSize: 16, marginRight: 6 }} />
                  {a.multiplier}× higher than baseline
                </div>

                <div className="fc-anomaly-compare">
                  <span>
                    Current: <strong>{formatCurrency(a.currentAmount)}</strong>
                  </span>
                  <span>
                    Avg: <strong>{formatCurrency(a.baselineAverage)}</strong>
                  </span>
                </div>

                <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                  {a.kind === "single_outlier"
                    ? `${moment(a.date).format("DD MMM YYYY")} • ${a.category} • +${formatCurrency(
                        a.difference
                      )} above median`
                    : `Last 30d vs ${a.baselineMonths}-mo avg • +${formatCurrency(a.difference)}${
                        a.zScore !== null ? ` • Z=${a.zScore}` : ""
                      }`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ForecastsPanel;
