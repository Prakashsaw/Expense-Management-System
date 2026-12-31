import React, { useMemo } from "react";
import { Empty, Progress, Tag } from "antd";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import moment from "moment";
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  WalletOutlined,
  RiseOutlined,
  TagOutlined,
  SwapOutlined,
} from "@ant-design/icons";
import { useTheme } from "../contexts/ThemeContext";
import { useCurrency } from "../contexts/CurrencyContext";
import {
  formatCurrency,
  formatCompactCurrency,
  safePercent,
} from "../utils/formatters";
import "./Analytics.css";

const PIE_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#dc2626",
  "#0284c7",
  "#64748b",
  "#0d9488",
  "#3b82f6",
  "#ea580c",
  "#0891b2",
];

const cleanCategoryLabel = (name = "") =>
  name.replace(/^(Income|Expense) in /i, "").trim() || name;

const CustomTooltip = ({ active, payload, label, isDark }) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div
      className={`analytics-tooltip ${isDark ? "dark" : ""}`}
    >
      {label && <div className="analytics-tooltip-label">{label}</div>}
      {payload.map((entry, idx) => (
        <div key={idx} className="analytics-tooltip-row">
          <span
            className="analytics-tooltip-dot"
            style={{ backgroundColor: entry.color || entry.payload?.fill }}
          />
          <span className="analytics-tooltip-name">{entry.name}:</span>
          <span className="analytics-tooltip-value">
            {formatCurrency(entry.value)}
          </span>
        </div>
      ))}
    </div>
  );
};

const Analytics = ({ allTransection = [] }) => {
  const { isDark } = useTheme();
  useCurrency();

  const metrics = useMemo(() => {
    const ledgerTxs = allTransection.filter(
      (t) => t.type === "Income" || t.type === "Expense"
    );
    const totalTransaction = ledgerTxs.length;
    const incomeTxs = ledgerTxs.filter((t) => t.type === "Income");
    const expenseTxs = ledgerTxs.filter((t) => t.type === "Expense");

    const totalIncome = incomeTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const totalExpense = expenseTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const totalTurnover = totalIncome + totalExpense;
    const netBalance = totalIncome - totalExpense;
    const savingsRate =
      totalIncome > 0 ? Number((((totalIncome - totalExpense) / totalIncome) * 100).toFixed(1)) : 0;
    const avgTransaction = totalTransaction > 0 ? totalTurnover / totalTransaction : 0;

    // Group category totals
    const incomeByCat = {};
    const expenseByCat = {};
    allTransection.forEach((tx) => {
      const cat = tx.category || "Uncategorized";
      const amt = Number(tx.amount) || 0;
      if (tx.type === "Income") {
        incomeByCat[cat] = (incomeByCat[cat] || 0) + amt;
      } else if (tx.type === "Expense") {
        expenseByCat[cat] = (expenseByCat[cat] || 0) + amt;
      }
    });

    const incomeBreakdown = Object.entries(incomeByCat)
      .map(([name, value]) => ({
        name: cleanCategoryLabel(name),
        rawName: name,
        value,
        percent: safePercent(value, totalIncome, 1),
      }))
      .sort((a, b) => b.value - a.value);

    const expenseBreakdown = Object.entries(expenseByCat)
      .map(([name, value]) => ({
        name: cleanCategoryLabel(name),
        rawName: name,
        value,
        percent: safePercent(value, totalExpense, 1),
      }))
      .sort((a, b) => b.value - a.value);

    // Trend series: group by day if date span <= 45 days, else by month
    let dateMin = null;
    let dateMax = null;
    allTransection.forEach((tx) => {
      const m = moment(tx.date);
      if (!m.isValid()) return;
      if (!dateMin || m.isBefore(dateMin)) dateMin = m.clone();
      if (!dateMax || m.isAfter(dateMax)) dateMax = m.clone();
    });

    const useDaily = dateMin && dateMax ? dateMax.diff(dateMin, "days") <= 45 : false;
    const bucketMap = new Map();

    allTransection.forEach((tx) => {
      const m = moment(tx.date);
      if (!m.isValid()) return;
      const sortKey = useDaily ? m.format("YYYY-MM-DD") : m.format("YYYY-MM");
      const label = useDaily ? m.format("DD MMM") : m.format("MMM YYYY");
      if (!bucketMap.has(sortKey)) {
        bucketMap.set(sortKey, { sortKey, label, Income: 0, Expense: 0 });
      }
      const bucket = bucketMap.get(sortKey);
      const amt = Number(tx.amount) || 0;
      if (tx.type === "Income") bucket.Income += amt;
      else if (tx.type === "Expense") bucket.Expense += amt;
    });

    const trendData = Array.from(bucketMap.values()).sort((a, b) =>
      a.sortKey.localeCompare(b.sortKey)
    );

    return {
      totalTransaction,
      incomeCount: incomeTxs.length,
      expenseCount: expenseTxs.length,
      totalIncome,
      totalExpense,
      totalTurnover,
      netBalance,
      savingsRate,
      avgTransaction,
      topExpense: expenseBreakdown[0] || null,
      incomeBreakdown,
      expenseBreakdown,
      trendData,
      useDaily,
    };
  }, [allTransection]);

  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(148, 163, 184, 0.25)";

  if (metrics.totalTransaction === 0) {
    return (
      <div className="analytics-empty-state">
        <Empty
          description={
            <span style={{ color: "var(--text-secondary)" }}>
              No transactions found for this period. Add a transaction or widen your filter to see charts and insights.
            </span>
          }
        />
      </div>
    );
  }

  return (
    <div className="analytics-root">
      {/* KPI Summary Strip */}
      <div className="analytics-kpi-grid">
        <div className="analytics-kpi-card kpi-balance">
          <div className="analytics-kpi-icon">
            <WalletOutlined />
          </div>
          <div className="analytics-kpi-body">
            <span className="analytics-kpi-label">Net Balance</span>
            <span
              className={`analytics-kpi-value ${
                metrics.netBalance >= 0 ? "positive" : "negative"
              }`}
            >
              {formatCurrency(metrics.netBalance)}
            </span>
            <span className="analytics-kpi-sub">
              {metrics.savingsRate}% savings rate
            </span>
          </div>
        </div>

        <div className="analytics-kpi-card kpi-income">
          <div className="analytics-kpi-icon">
            <ArrowUpOutlined />
          </div>
          <div className="analytics-kpi-body">
            <span className="analytics-kpi-label">Total Income</span>
            <span className="analytics-kpi-value positive">
              {formatCurrency(metrics.totalIncome)}
            </span>
            <span className="analytics-kpi-sub">
              {metrics.incomeCount} transaction{metrics.incomeCount !== 1 ? "s" : ""} (
              {safePercent(metrics.incomeCount, metrics.totalTransaction)}%)
            </span>
          </div>
        </div>

        <div className="analytics-kpi-card kpi-expense">
          <div className="analytics-kpi-icon">
            <ArrowDownOutlined />
          </div>
          <div className="analytics-kpi-body">
            <span className="analytics-kpi-label">Total Expense</span>
            <span className="analytics-kpi-value negative">
              {formatCurrency(metrics.totalExpense)}
            </span>
            <span className="analytics-kpi-sub">
              {metrics.expenseCount} transaction{metrics.expenseCount !== 1 ? "s" : ""} (
              {safePercent(metrics.expenseCount, metrics.totalTransaction)}%)
            </span>
          </div>
        </div>

        <div className="analytics-kpi-card kpi-avg">
          <div className="analytics-kpi-icon">
            {metrics.topExpense ? <TagOutlined /> : <RiseOutlined />}
          </div>
          <div className="analytics-kpi-body">
            <span className="analytics-kpi-label">Top Expense</span>
            <span className="analytics-kpi-value">
              {metrics.topExpense ? metrics.topExpense.name : "None"}
            </span>
            <span className="analytics-kpi-sub">
              {metrics.topExpense
                ? `${formatCurrency(metrics.topExpense.value)} • Avg tx ${formatCurrency(
                    metrics.avgTransaction
                  )}`
                : `Avg tx ${formatCurrency(metrics.avgTransaction)}`}
            </span>
          </div>
        </div>
      </div>

      {/* Income vs Expense Trend Chart */}
      <div className="analytics-panel">
        <div className="analytics-panel-header">
          <div>
            <h3 className="analytics-panel-title">Income vs Expense Trend</h3>
            <span className="analytics-panel-subtitle">
              Grouped {metrics.useDaily ? "daily" : "monthly"} • Total turnover{" "}
              {formatCurrency(metrics.totalTurnover)}
            </span>
          </div>
          <Tag color="blue" icon={<SwapOutlined />}>
            {metrics.totalTransaction} Entries
          </Tag>
        </div>
        <div className="analytics-chart-box">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart
              data={metrics.trendData}
              margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} />
              <YAxis
                tick={{ fill: axisColor, fontSize: 12 }}
                tickFormatter={(v) => formatCompactCurrency(v)}
              />
              <Tooltip content={<CustomTooltip isDark={isDark} />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={42} />
              <Bar dataKey="Expense" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Donut Charts Grid */}
      <div className="analytics-two-col">
        <div className="analytics-panel">
          <div className="analytics-panel-header">
            <h3 className="analytics-panel-title">Expense Breakdown</h3>
            <Tag color="red">{formatCurrency(metrics.totalExpense)}</Tag>
          </div>
          {metrics.expenseBreakdown.length === 0 ? (
            <Empty description="No expenses in this period" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div className="analytics-chart-box">
              <ResponsiveContainer width="100%" height={270}>
                <PieChart>
                  <Pie
                    data={metrics.expenseBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={95}
                    paddingAngle={3}
                  >
                    {metrics.expenseBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip isDark={isDark} />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="analytics-panel">
          <div className="analytics-panel-header">
            <h3 className="analytics-panel-title">Income Breakdown</h3>
            <Tag color="green">{formatCurrency(metrics.totalIncome)}</Tag>
          </div>
          {metrics.incomeBreakdown.length === 0 ? (
            <Empty description="No income in this period" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div className="analytics-chart-box">
              <ResponsiveContainer width="100%" height={270}>
                <PieChart>
                  <Pie
                    data={metrics.incomeBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={95}
                    paddingAngle={3}
                  >
                    {metrics.incomeBreakdown.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={PIE_COLORS[(idx + 1) % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip isDark={isDark} />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Categorywise Progress Lists */}
      <div className="analytics-two-col">
        <div className="analytics-panel">
          <div className="analytics-panel-header">
            <h3 className="analytics-panel-title">Categorywise Expense</h3>
          </div>
          <div className="analytics-category-list">
            {metrics.expenseBreakdown.length === 0 ? (
              <p className="analytics-muted-text">No expense transactions found.</p>
            ) : (
              metrics.expenseBreakdown.map((item) => (
                <div key={item.rawName} className="analytics-category-item">
                  <div className="analytics-category-row">
                    <span className="analytics-category-name">{item.name}</span>
                    <span className="analytics-category-amount negative">
                      {formatCurrency(item.value)}
                    </span>
                  </div>
                  <Progress
                    percent={item.percent}
                    strokeColor="#ef4444"
                    trailColor={isDark ? "#334155" : "#e2e8f0"}
                    size="small"
                  />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="analytics-panel">
          <div className="analytics-panel-header">
            <h3 className="analytics-panel-title">Categorywise Income</h3>
          </div>
          <div className="analytics-category-list">
            {metrics.incomeBreakdown.length === 0 ? (
              <p className="analytics-muted-text">No income transactions found.</p>
            ) : (
              metrics.incomeBreakdown.map((item) => (
                <div key={item.rawName} className="analytics-category-item">
                  <div className="analytics-category-row">
                    <span className="analytics-category-name">{item.name}</span>
                    <span className="analytics-category-amount positive">
                      {formatCurrency(item.value)}
                    </span>
                  </div>
                  <Progress
                    percent={item.percent}
                    strokeColor="#10b981"
                    trailColor={isDark ? "#334155" : "#e2e8f0"}
                    size="small"
                  />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Analytics;
