import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Progress, Tag, Spin, Select, Empty, Alert, DatePicker } from "antd";
import {
  PlusOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  WalletOutlined,
  BellOutlined,
  TeamOutlined,
  RightOutlined,
  WarningOutlined,
  SwapOutlined,
  AreaChartOutlined,
  SyncOutlined,
  SafetyCertificateOutlined,
  BankOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import moment from "moment";
import Layout from "../components/Layout/Layout";
import ErrorAlert from "../components/common/ErrorAlert";
import { useApiWithMessage } from "../hooks/useApi";
import { useTheme } from "../contexts/ThemeContext";
import { useCurrency } from "../contexts/CurrencyContext";
import {
  formatCurrency,
  formatCompactCurrency,
  safePercent,
  getRelativeDueLabel,
} from "../utils/formatters";
import "./DashboardOverview.css";

const { RangePicker } = DatePicker;

const PERIOD_OPTIONS = [
  { value: "7", label: "Last 1 Week" },
  { value: "30", label: "Last 1 Month" },
  { value: "90", label: "Last 3 Months" },
  { value: "365", label: "Last 1 Year" },
  { value: "custom", label: "Custom Range" },
];

const DashboardOverview = () => {
  const [frequency, setFrequency] = useState("365");
  const [selectedDate, setSelectedDate] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [upcomingBills, setUpcomingBills] = useState([]);
  const [groups, setGroups] = useState([]);
  const [pendingDeletion, setPendingDeletion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const { request } = useApiWithMessage();
  const { isDark } = useTheme();
  const { preferredCurrency } = useCurrency(); // Re-render live whenever user updates display currency or numbering
  const navigate = useNavigate();

  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user")) || {};
    } catch {
      return {};
    }
  }, []);

  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : "there";

  const fetchOverviewData = useCallback(async () => {
    // Wait until both start and end dates are picked for Custom Range
    if (frequency === "custom" && (!selectedDate || selectedDate.length < 2)) {
      return;
    }

    setLoading(true);
    setError(null);

    const formattedDates =
      frequency === "custom" && selectedDate?.length === 2
        ? [
            selectedDate[0].format("YYYY-MM-DD"),
            selectedDate[1].format("YYYY-MM-DD"),
          ]
        : [];

    const [txRes, budgetRes, billRes, groupRes, deletionRes] = await Promise.all([
      request(
        {
          url: "/api/v1/transections/get-transection",
          method: "POST",
          data: { frequency, selectedDate: formattedDates, type: "all" },
          requiresAuth: true,
        },
        { showSuccess: false, showError: false }
      ),
      request(
        {
          url: "/api/v1/budgets/all?isActive=true",
          method: "GET",
          requiresAuth: true,
        },
        { showSuccess: false, showError: false }
      ),
      request(
        {
          url: "/api/v1/bills/upcoming",
          method: "GET",
          requiresAuth: true,
        },
        { showSuccess: false, showError: false }
      ),
      request(
        {
          url: "/api/v1/groups/all",
          method: "GET",
          requiresAuth: true,
        },
        { showSuccess: false, showError: false }
      ),
      request(
        {
          url: "/api/v1/users/account-deletion-status",
          method: "GET",
          requiresAuth: true,
        },
        { showSuccess: false, showError: false }
      ),
    ]);

    if (txRes.error) {
      setError(txRes.error);
    }
    setTransactions(txRes.data?.transactions || []);
    setBudgets(budgetRes.data?.budgets || []);
    setUpcomingBills(billRes.data?.bills || []);
    setGroups(groupRes.data?.groups || []);
    setPendingDeletion(deletionRes.data?.deletionRequest || null);
    setLoading(false);
  }, [frequency, selectedDate, request]);

  useEffect(() => {
    fetchOverviewData();
  }, [fetchOverviewData]);

  const summary = useMemo(() => {
    const totalIncome = transactions
      .filter((t) => t.type === "Income")
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const totalExpense = transactions
      .filter((t) => t.type === "Expense")
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const netBalance = totalIncome - totalExpense;
    const savingsRate =
      totalIncome > 0
        ? Number((((totalIncome - totalExpense) / totalIncome) * 100).toFixed(1))
        : 0;

    // Build chart preview data (daily for short ranges, monthly for longer ranges)
    const isShortCustom =
      frequency === "custom" &&
      selectedDate?.length === 2 &&
      selectedDate[1].diff(selectedDate[0], "days") <= 45;
    const useDaily =
      frequency === "custom" ? isShortCustom : Number(frequency) <= 30;
    const buckets = new Map();
    transactions.forEach((tx) => {
      const m = moment(tx.date);
      if (!m.isValid()) return;
      const key = useDaily ? m.format("YYYY-MM-DD") : m.format("YYYY-MM");
      const label = useDaily ? m.format("DD MMM") : m.format("MMM YY");
      if (!buckets.has(key)) {
        buckets.set(key, { key, label, Income: 0, Expense: 0 });
      }
      const entry = buckets.get(key);
      if (tx.type === "Income") entry.Income += Number(tx.amount) || 0;
      if (tx.type === "Expense") entry.Expense += Number(tx.amount) || 0;
    });

    const chartData = Array.from(buckets.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );

    const recentTransactions = [...transactions]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 6);

    const topBudgets = [...budgets]
      .sort((a, b) => (b.percentageUsed || 0) - (a.percentageUsed || 0))
      .slice(0, 4);

    const alertBudgetCount = budgets.filter(
      (b) => b.isOverBudget || b.alertStatus === "alert"
    ).length;

    return {
      totalIncome,
      totalExpense,
      netBalance,
      savingsRate,
      chartData,
      recentTransactions,
      topBudgets,
      alertBudgetCount,
    };
  }, [transactions, budgets, frequency, selectedDate]);

  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "rgba(148,163,184,0.14)" : "rgba(148,163,184,0.22)";

  return (
    <Layout>
      <div className="overview-page">
        <ErrorAlert error={error} onClose={() => setError(null)} />

        {pendingDeletion && pendingDeletion.status === "PENDING" && (
          <Alert
            type="warning"
            showIcon
            icon={<WarningOutlined />}
            style={{ marginBottom: 16, borderRadius: 12 }}
            message={`Account deletion scheduled for ${moment(
              pendingDeletion.scheduledDeletionAt
            ).format("DD MMM YYYY")} (${Math.max(
              0,
              Math.ceil(
                (new Date(pendingDeletion.scheduledDeletionAt).getTime() - Date.now()) /
                  (24 * 60 * 60 * 1000)
              )
            )} days remaining)`}
            description="Your account and associated data will be permanently deleted on that date unless you cancel."
            action={
              <Button
                type="primary"
                size="small"
                onClick={() => navigate("/user/user-profile?tab=security")}
              >
                Manage / Cancel
              </Button>
            }
          />
        )}

        {/* Welcome & Quick Actions Header */}
        <section className="overview-hero">
          <div>
            <h2 className="overview-greeting">Welcome back, {firstName}</h2>
            <p className="overview-subtext">
              Here is a live snapshot of your finances, budgets, bills, and shared groups.
            </p>
          </div>
          <div className="overview-hero-actions" style={{ flexWrap: "wrap" }}>
            <Select
              value={frequency}
              onChange={(val) => {
                setFrequency(val);
                if (val !== "custom") {
                  setSelectedDate([]);
                }
              }}
              style={{ width: 155 }}
              aria-label="Select overview time period"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <Select.Option key={opt.value} value={opt.value}>
                  {opt.label}
                </Select.Option>
              ))}
            </Select>
            {frequency === "custom" && (
              <RangePicker
                value={selectedDate}
                onChange={(values) => setSelectedDate(values || [])}
                format="YYYY-MM-DD"
                allowClear
              />
            )}
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate("/user/transactions?new=1")}
              className="overview-primary-btn"
            >
              Add Entry
            </Button>
          </div>
        </section>

        {/* Quick Navigation Pills */}
        <div className="overview-quick-actions">
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/transactions")}
          >
            <SwapOutlined /> Transactions
          </button>
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/analytics")}
          >
            <AreaChartOutlined /> Analytics
          </button>
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/budgets")}
          >
            <WalletOutlined /> Budgets
            {summary.alertBudgetCount > 0 && (
              <span className="chip-badge warning">{summary.alertBudgetCount}</span>
            )}
          </button>
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/recurring")}
          >
            <SyncOutlined /> Recurring
          </button>
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/accounts")}
          >
            <BankOutlined /> Accounts
          </button>
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/insights")}
          >
            <SafetyCertificateOutlined /> Smart Audit
          </button>
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/bills")}
          >
            <BellOutlined /> Bill Reminders
            {upcomingBills.length > 0 && (
              <span className="chip-badge info">{upcomingBills.length}</span>
            )}
          </button>
          <button
            type="button"
            className="quick-action-chip"
            onClick={() => navigate("/user/groups")}
          >
            <TeamOutlined /> Group Expenses
          </button>
        </div>

        {loading ? (
          <div className="overview-loading">
            <Spin size="large" tip="Loading your dashboard..." />
          </div>
        ) : (
          <>
            {/* 4 KPI Cards */}
            <section className="overview-kpi-grid">
              <div className="overview-kpi-card hero-balance">
                <div className="kpi-top">
                  <span className="kpi-label">Net Balance</span>
                  <WalletOutlined className="kpi-icon" />
                </div>
                <div className="kpi-value">{formatCurrency(summary.netBalance)}</div>
                <span className="kpi-meta">
                  {summary.netBalance >= 0 ? "Positive cashflow" : "Spending exceeded income"}
                </span>
              </div>

              <div className="overview-kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">Total Income</span>
                  <span className="kpi-badge positive">
                    <ArrowUpOutlined />
                  </span>
                </div>
                <div className="kpi-value positive">
                  {formatCurrency(summary.totalIncome)}
                </div>
                <span className="kpi-meta">
                  {transactions.filter((t) => t.type === "Income").length} income entries
                </span>
              </div>

              <div className="overview-kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">Total Expense</span>
                  <span className="kpi-badge negative">
                    <ArrowDownOutlined />
                  </span>
                </div>
                <div className="kpi-value negative">
                  {formatCurrency(summary.totalExpense)}
                </div>
                <span className="kpi-meta">
                  {transactions.filter((t) => t.type === "Expense").length} expense entries
                </span>
              </div>

              <div className="overview-kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">Savings Rate</span>
                  <span className="kpi-badge neutral">%</span>
                </div>
                <div className="kpi-value">
                  {summary.totalIncome > 0 ? `${summary.savingsRate}%` : "0%"}
                </div>
                <span className="kpi-meta">
                  {(() => {
                    const count = transactions.filter(
                      (t) => t.type === "Income" || t.type === "Expense"
                    ).length;
                    return `${count} total transaction${count !== 1 ? "s" : ""}`;
                  })()}
                </span>
              </div>
            </section>

            {/* Main Grid: Cashflow Chart + Upcoming Bills */}
            <section className="overview-main-grid">
              <div className="overview-card">
                <div className="overview-card-header">
                  <div>
                    <h3 className="overview-card-title">Cashflow Overview</h3>
                    <span className="overview-card-subtitle">
                      Income vs Expense for selected period
                    </span>
                  </div>
                  <Link to="/user/analytics" className="overview-card-link">
                    Full Analytics <RightOutlined />
                  </Link>
                </div>
                {summary.chartData.length === 0 ? (
                  <Empty
                    description="No transactions in this period"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  >
                    <Button
                      type="primary"
                      size="small"
                      onClick={() => navigate("/user/transactions?new=1")}
                    >
                      Add First Transaction
                    </Button>
                  </Empty>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      data={summary.chartData}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} />
                      <YAxis
                        tick={{ fill: axisColor, fontSize: 11 }}
                        tickFormatter={(v) => formatCompactCurrency(v)}
                      />
                      <Tooltip
                        formatter={(val) => formatCurrency(val)}
                        contentStyle={{
                          background: isDark ? "#1e293b" : "#ffffff",
                          borderColor: isDark ? "#475569" : "#e2e8f0",
                          borderRadius: 10,
                          color: isDark ? "#f1f5f9" : "#0f172a",
                        }}
                      />
                      <Bar dataKey="Income" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={36} />
                      <Bar dataKey="Expense" fill="#ef4444" radius={[5, 5, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="overview-card">
                <div className="overview-card-header">
                  <div>
                    <h3 className="overview-card-title">Upcoming Bills</h3>
                    <span className="overview-card-subtitle">Due within next 7 days</span>
                  </div>
                  <Link to="/user/bills" className="overview-card-link">
                    View All <RightOutlined />
                  </Link>
                </div>
                {upcomingBills.length === 0 ? (
                  <Empty
                    description="No upcoming bills due soon"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                ) : (
                  <div className="overview-list">
                    {upcomingBills.slice(0, 4).map((bill) => {
                      const due = getRelativeDueLabel(bill.dueDate);
                      return (
                        <div key={bill.reminderId} className="overview-list-item">
                          <div className="list-item-main">
                            <span className="list-item-title">{bill.billName}</span>
                            <Tag color={due.status} style={{ margin: 0 }}>
                              {due.text}
                            </Tag>
                          </div>
                          <span className="list-item-amount negative">
                            {formatCurrency(bill.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Bottom Grid: Recent Transactions + Budgets + Groups */}
            <section className="overview-bottom-grid">
              <div className="overview-card span-2">
                <div className="overview-card-header">
                  <div>
                    <h3 className="overview-card-title">Recent Transactions</h3>
                    <span className="overview-card-subtitle">Latest activity</span>
                  </div>
                  <Link to="/user/transactions" className="overview-card-link">
                    Manage All <RightOutlined />
                  </Link>
                </div>
                {summary.recentTransactions.length === 0 ? (
                  <Empty
                    description="No transactions yet"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                ) : (
                  <div className="overview-list">
                    {summary.recentTransactions.map((tx) => (
                      <div key={tx.transactionId} className="overview-list-item">
                        <div className="list-item-main">
                          <span
                            className={`tx-type-dot ${
                              tx.type === "Income" ? "income" : "expense"
                            }`}
                          />
                          <div className="list-item-text">
                            <span className="list-item-title">
                              {tx.description || tx.category}
                            </span>
                            <span className="list-item-sub">
                              {tx.category} • {moment(tx.date).format("DD MMM YYYY")}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`list-item-amount ${
                            tx.type === "Income" ? "positive" : "negative"
                          }`}
                        >
                          {tx.type === "Income" ? "+" : "-"}
                          {formatCurrency(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="overview-side-stack">
                <div className="overview-card">
                  <div className="overview-card-header">
                    <h3 className="overview-card-title">Budget Watch</h3>
                    <Link to="/user/budgets" className="overview-card-link">
                      Budgets <RightOutlined />
                    </Link>
                  </div>
                  {summary.topBudgets.length === 0 ? (
                    <Empty
                      description="No active budgets"
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                    />
                  ) : (
                    <div className="overview-budgets">
                      {summary.topBudgets.map((budget) => {
                        const pct = safePercent(budget.spent, budget.amount, 0);
                        const stroke = budget.isOverBudget
                          ? "#ef4444"
                          : budget.alertStatus === "alert"
                          ? "#f59e0b"
                          : "#10b981";
                        return (
                          <div key={budget.budgetId} className="budget-mini-item">
                            <div className="budget-mini-top">
                              <span className="list-item-title">
                                {(budget.isOverBudget || budget.alertStatus === "alert") && (
                                  <WarningOutlined
                                    style={{ color: stroke, marginRight: 6 }}
                                  />
                                )}
                                {budget.category.replace(/^(Income|Expense) in /i, "")}
                              </span>
                              <span className="list-item-sub">
                                {formatCurrency(budget.spent)} / {formatCurrency(budget.amount)}
                              </span>
                            </div>
                            <Progress
                              percent={pct}
                              strokeColor={stroke}
                              trailColor={isDark ? "#334155" : "#e2e8f0"}
                              size="small"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="overview-card">
                  <div className="overview-card-header">
                    <h3 className="overview-card-title">Group Expenses</h3>
                    <Link to="/user/groups" className="overview-card-link">
                      Groups <RightOutlined />
                    </Link>
                  </div>
                  {groups.length === 0 ? (
                    <Empty
                      description="No expense groups yet"
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                    />
                  ) : (
                    <div className="overview-list">
                      {groups.slice(0, 3).map((g) => (
                        <div
                          key={g.groupId}
                          className="overview-list-item"
                          style={{ cursor: "pointer" }}
                          onClick={() => navigate(`/user/groups/${g.groupId}`)}
                        >
                          <div className="list-item-text">
                            <span className="list-item-title">{g.groupName}</span>
                            <span className="list-item-sub">
                              {g.groupType} • {g.members?.length || 0} members
                            </span>
                          </div>
                          <Tag color="purple">
                            {(g.currency || "INR") === "INR"
                              ? preferredCurrency
                              : g.currency}
                          </Tag>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </Layout>
  );
};

export default DashboardOverview;
