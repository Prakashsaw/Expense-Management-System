import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Progress,
  Tag,
  Empty,
  Spin,
  Popconfirm,
  Switch,
  Tooltip,
  Alert,
  message,
} from "antd";
import {
  PlusOutlined,
  SwapOutlined,
  BankOutlined,
  WalletOutlined,
  CreditCardOutlined,
  RiseOutlined,
  SafetyCertificateOutlined,
  EditOutlined,
  DeleteOutlined,
  StarFilled,
  StarOutlined,
  ArrowRightOutlined,
  DollarOutlined,
  CalendarOutlined,
  InboxOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
} from "recharts";
import moment from "moment";
import Layout from "../../components/Layout/Layout";
import { useApiWithMessage } from "../../hooks/useApi";
import { useTheme } from "../../contexts/ThemeContext";
import { useCurrency } from "../../contexts/CurrencyContext";
import {
  formatCurrency,
  formatCompactCurrency,
  getActiveCurrencySymbol,
  toInputAmount,
  fromInputAmount,
  parseCurrencyInput,
} from "../../utils/formatters";
import "./AccountsWallets.css";
import "../TransactionFormModal.css";

const { Option } = Select;

const ACCOUNT_TYPE_META = {
  bank: { label: "Bank Account", color: "#2563eb", icon: BankOutlined, isLiability: false },
  cash: { label: "Cash", color: "#059669", icon: DollarOutlined, isLiability: false },
  wallet: { label: "Digital Wallet", color: "#0284c7", icon: WalletOutlined, isLiability: false },
  investment: { label: "Investment", color: "#7c3aed", icon: RiseOutlined, isLiability: false },
  credit_card: { label: "Credit Card", color: "#dc2626", icon: CreditCardOutlined, isLiability: true },
  loan: { label: "Loan / EMI", color: "#d97706", icon: SafetyCertificateOutlined, isLiability: true },
};

const COLOR_SWATCHES = [
  "#2563eb",
  "#059669",
  "#0284c7",
  "#7c3aed",
  "#dc2626",
  "#d97706",
  "#0d9488",
  "#475569",
];

const getUtilColor = (pct) => {
  if (pct >= 70) return "#ef4444";
  if (pct >= 30) return "#f59e0b";
  return "#10b981";
};

const AccountsWallets = () => {
  const [accounts, setAccounts] = useState([]);
  const [netWorthSummary, setNetWorthSummary] = useState({
    totalAssets: 0,
    totalLiabilities: 0,
    netWorth: 0,
    totalCreditLimit: 0,
    totalCreditUsed: 0,
    creditUtilization: 0,
    activeCount: 0,
    archivedCount: 0,
  });
  const [typeBreakdown, setTypeBreakdown] = useState([]);
  const [recentTransfers, setRecentTransfers] = useState([]);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [formType, setFormType] = useState("bank");
  const [selectedColor, setSelectedColor] = useState("#2563eb");
  const [savingAccount, setSavingAccount] = useState(false);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [savingTransfer, setSavingTransfer] = useState(false);
  const [openPopId, setOpenPopId] = useState(null);

  const [accountForm] = Form.useForm();
  const [transferForm] = Form.useForm();
  const { request } = useApiWithMessage();
  const { isDark } = useTheme();
  const { preferredCurrency, fxRates } = useCurrency();
  const currencySymbol = getActiveCurrencySymbol(preferredCurrency);

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    const res = await request(
      {
        url: `/api/v1/accounts/all?includeArchived=${showArchived ? "true" : "false"}`,
        method: "GET",
        requiresAuth: true,
      },
      { showSuccess: false, showError: true }
    );
    setLoading(false);
    if (res.data?.status === "success") {
      setAccounts(res.data.accounts || []);
      if (res.data.netWorthSummary) setNetWorthSummary(res.data.netWorthSummary);
      setTypeBreakdown(res.data.typeBreakdown || []);
      setRecentTransfers(res.data.recentTransfers || []);
    }
  }, [request, showArchived]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.isArchived),
    [accounts]
  );
  const assetAccounts = useMemo(
    () => accounts.filter((a) => !a.isLiability),
    [accounts]
  );
  const liabilityAccounts = useMemo(
    () => accounts.filter((a) => a.isLiability),
    [accounts]
  );

  const openCreateModal = (presetType = "bank") => {
    setEditingAccount(null);
    const meta = ACCOUNT_TYPE_META[presetType] || ACCOUNT_TYPE_META.bank;
    setFormType(presetType);
    setSelectedColor(meta.color);
    accountForm.resetFields();
    accountForm.setFieldsValue({
      type: presetType,
      openingBalance: 0,
      isDefault: activeAccounts.length === 0,
    });
    setAccountModalOpen(true);
  };

  const openEditModal = (acc) => {
    setEditingAccount(acc);
    setFormType(acc.type);
    setSelectedColor(acc.color || ACCOUNT_TYPE_META[acc.type]?.color || "#2563eb");
    accountForm.setFieldsValue({
      name: acc.name,
      type: acc.type,
      institution: acc.institution || "",
      last4: acc.last4 || "",
      openingBalance: toInputAmount(acc.openingBalance || 0, preferredCurrency, fxRates),
      creditLimit: acc.creditLimit
        ? toInputAmount(acc.creditLimit, preferredCurrency, fxRates)
        : undefined,
      billingDay: acc.billingDay || undefined,
      dueDay: acc.dueDay || undefined,
      notes: acc.notes || "",
    });
    setAccountModalOpen(true);
  };

  const openTransferModal = (fromAcc = null) => {
    if (activeAccounts.length < 2) {
      message.info("Create at least 2 active accounts to record an internal transfer.");
      return;
    }
    const fromId = fromAcc?.accountId || activeAccounts[0]?.accountId;
    const toCandidate = activeAccounts.find((a) => a.accountId !== fromId);
    transferForm.resetFields();
    transferForm.setFieldsValue({
      fromAccountId: fromId,
      toAccountId: toCandidate?.accountId,
      date: moment(),
    });
    setTransferModalOpen(true);
  };

  const handleSaveAccount = async (values) => {
    setSavingAccount(true);
    try {
      const payload = {
        name: values.name,
        type: values.type,
        institution: values.institution || "",
        last4: values.last4 || "",
        openingBalance: fromInputAmount(values.openingBalance || 0, preferredCurrency, fxRates),
        creditLimit:
          values.type === "credit_card"
            ? fromInputAmount(values.creditLimit || 0, preferredCurrency, fxRates)
            : 0,
        billingDay: values.type === "credit_card" ? values.billingDay || null : null,
        dueDay: values.type === "credit_card" ? values.dueDay || null : null,
        color: selectedColor,
        isDefault: Boolean(values.isDefault),
        notes: values.notes || "",
      };

      const isEdit = Boolean(editingAccount);
      const res = await request(
        {
          url: isEdit
            ? `/api/v1/accounts/${editingAccount.accountId}`
            : "/api/v1/accounts/create",
          method: isEdit ? "PUT" : "POST",
          data: payload,
          requiresAuth: true,
        },
        {
          successMessage: isEdit ? "Account updated!" : "Account added!",
          showError: true,
        }
      );
      if (!res.error) {
        setAccountModalOpen(false);
        setEditingAccount(null);
        accountForm.resetFields();
        fetchAccounts();
      }
    } finally {
      setSavingAccount(false);
    }
  };

  const handleSaveTransfer = async (values) => {
    if (values.fromAccountId === values.toAccountId) {
      message.warning("Source and destination accounts must be different.");
      return;
    }
    setSavingTransfer(true);
    try {
      const res = await request(
        {
          url: "/api/v1/accounts/transfer",
          method: "POST",
          data: {
            fromAccountId: values.fromAccountId,
            toAccountId: values.toAccountId,
            amount: fromInputAmount(values.amount, preferredCurrency, fxRates),
            date: values.date ? values.date.format("YYYY-MM-DD") : moment().format("YYYY-MM-DD"),
            refrence: values.refrence || "",
            description: values.description || "",
          },
          requiresAuth: true,
        },
        {
          successMessage: "Internal transfer recorded!",
          showError: true,
        }
      );
      if (!res.error) {
        setTransferModalOpen(false);
        transferForm.resetFields();
        fetchAccounts();
      }
    } finally {
      setSavingTransfer(false);
    }
  };

  const handleSetDefault = async (acc) => {
    const res = await request(
      {
        url: `/api/v1/accounts/${acc.accountId}/set-default`,
        method: "PATCH",
        requiresAuth: true,
      },
      { successMessage: `${acc.name} set as default account!`, showError: true }
    );
    if (!res.error) fetchAccounts();
  };

  const handleDeleteOrArchive = async (acc) => {
    const res = await request(
      {
        url: `/api/v1/accounts/${acc.accountId}`,
        method: "DELETE",
        requiresAuth: true,
      },
      { showSuccess: false, showError: true }
    );
    if (!res.error) {
      message.success(res.data?.message || "Account removed.");
      fetchAccounts();
    }
  };

  const handleRestore = async (acc) => {
    const res = await request(
      {
        url: `/api/v1/accounts/${acc.accountId}`,
        method: "PUT",
        data: { isArchived: false },
        requiresAuth: true,
      },
      { successMessage: `${acc.name} restored!`, showError: true }
    );
    if (!res.error) fetchAccounts();
  };

  const axisColor = isDark ? "#cbd5e1" : "#475569";
  const gridColor = isDark ? "rgba(148, 163, 184, 0.14)" : "#e2e8f0";

  const renderAccountCard = (acc) => {
    const meta = ACCOUNT_TYPE_META[acc.type] || ACCOUNT_TYPE_META.bank;
    const IconComp = meta.icon;
    const chipBg = acc.color || meta.color;

    return (
      <div
        key={acc.accountId}
        className={`acc-card ${acc.isArchived ? "archived" : ""}`}
      >
        <div className="acc-card-top">
          <div className="acc-card-identity">
            <span className="acc-icon-chip" style={{ background: chipBg }}>
              <IconComp />
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="acc-card-name">{acc.name}</div>
              <div className="acc-card-meta">
                {meta.label}
                {acc.institution ? ` • ${acc.institution}` : ""}
                {acc.last4 ? ` •••• ${acc.last4}` : ""}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
            {acc.isDefault && (
              <Tag color="blue" style={{ margin: 0 }}>
                Default
              </Tag>
            )}
            {acc.isArchived && (
              <Tag color="default" style={{ margin: 0 }}>
                Archived
              </Tag>
            )}
          </div>
        </div>

        <div className="acc-balance-block">
          <span className="acc-balance-label">
            {acc.isLiability ? "Current Debt Owed" : "Current Balance"}
          </span>
          <span className={`acc-balance-value ${acc.isLiability && acc.currentBalance > 0 ? "debt" : ""}`}>
            {formatCurrency(acc.currentBalance)}
          </span>
        </div>

        {acc.type === "credit_card" && (
          <div className="acc-credit-box">
            <div className="acc-credit-row">
              <span>Limit: {formatCurrency(acc.creditLimit || 0)}</span>
              <span>Avail: {formatCurrency(acc.availableCredit || 0)}</span>
            </div>
            {acc.creditLimit > 0 && (
              <Progress
                percent={Math.min(acc.utilizationPct, 100)}
                strokeColor={getUtilColor(acc.utilizationPct)}
                size="small"
                format={() => `${acc.utilizationPct.toFixed(0)}% used`}
              />
            )}
            {(acc.billingDay || acc.dueDay) && (
              <div className="acc-credit-row">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <CalendarOutlined />
                  {acc.billingDay ? `Bill: Day ${acc.billingDay}` : ""}
                  {acc.billingDay && acc.dueDay ? " • " : ""}
                  {acc.dueDay ? `Due: Day ${acc.dueDay}` : ""}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="acc-card-actions">
          {!acc.isArchived ? (
            <>
              <Button
                size="small"
                icon={<SwapOutlined />}
                onClick={() => openTransferModal(acc)}
              >
                Transfer
              </Button>
              {!acc.isDefault && (
                <Tooltip title="Set as default account">
                  <Button
                    size="small"
                    type="text"
                    icon={<StarOutlined />}
                    onClick={() => handleSetDefault(acc)}
                  />
                </Tooltip>
              )}
              {acc.isDefault && (
                <Tooltip title="Default account">
                  <StarFilled style={{ color: "#f59e0b", padding: "0 6px" }} />
                </Tooltip>
              )}
              <Button
                size="small"
                type="text"
                icon={<EditOutlined />}
                onClick={() => openEditModal(acc)}
              >
                Edit
              </Button>
              <Tooltip
                placement="bottom"
                open={openPopId === acc.accountId ? false : undefined}
                title={
                  acc.txCount > 0
                    ? "Archive account (keeps history)"
                    : "Delete empty account"
                }
              >
                <span style={{ display: "inline-flex" }}>
                  <Popconfirm
                    placement="top"
                    open={openPopId === acc.accountId}
                    onOpenChange={(isOpen) =>
                      setOpenPopId(isOpen ? acc.accountId : null)
                    }
                    title={
                      <div style={{ maxWidth: 230 }}>
                        <div style={{ fontWeight: 700, marginBottom: 4 }}>
                          {acc.txCount > 0 ? "Archive this account?" : "Delete this account?"}
                        </div>
                        <div style={{ fontSize: 12, opacity: 0.85, lineHeight: 1.4 }}>
                          {acc.txCount > 0
                            ? `Has ${acc.txCount} linked entr${
                                acc.txCount === 1 ? "y" : "ies"
                              }. Archiving hides it while keeping your history intact.`
                            : "This empty account will be permanently deleted."}
                        </div>
                      </div>
                    }
                    okText={acc.txCount > 0 ? "Archive" : "Delete"}
                    okButtonProps={{ danger: acc.txCount === 0 }}
                    onConfirm={() => {
                      setOpenPopId(null);
                      handleDeleteOrArchive(acc);
                    }}
                  >
                    <Button
                      size="small"
                      type="text"
                      danger={acc.txCount === 0}
                      className={acc.txCount > 0 ? "acc-archive-btn" : ""}
                      aria-label={acc.txCount > 0 ? "Archive account" : "Delete empty account"}
                      icon={acc.txCount > 0 ? <InboxOutlined /> : <DeleteOutlined />}
                    />
                  </Popconfirm>
                </span>
              </Tooltip>
            </>
          ) : (
            <Button size="small" type="primary" ghost onClick={() => handleRestore(acc)}>
              Restore Account
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <Layout>
      <div className="acc-page">
        {/* Hero Header */}
        <div className="acc-hero-banner">
          <div className="acc-hero-copy">
            <h2>Accounts, Wallets &amp; Net Worth</h2>
            <p>
              Track Bank Accounts, Cash, Credit Cards, Investments &amp; Loans separately.
              Internal transfers update balances cleanly without inflating Income or Expense totals.
            </p>
          </div>
          <div className="acc-hero-actions">
            <Button
              size="large"
              icon={<SwapOutlined />}
              onClick={() => openTransferModal()}
            >
              Transfer
            </Button>
            <Button
              type="primary"
              size="large"
              icon={<PlusOutlined />}
              onClick={() => openCreateModal("bank")}
            >
              Add Account
            </Button>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "64px 0" }}>
            <Spin size="large" />
          </div>
        ) : (
          <>
            {/* Net Worth KPI Row */}
            <div className="acc-kpi-grid">
              <div className="acc-kpi-card hero">
                <span className="acc-kpi-label">
                  Net Worth <RiseOutlined />
                </span>
                <span className="acc-kpi-val">
                  {formatCurrency(netWorthSummary.netWorth)}
                </span>
                <span className="acc-kpi-sub">
                  Assets minus Liabilities ({netWorthSummary.activeCount} active)
                </span>
              </div>

              <div className="acc-kpi-card">
                <span className="acc-kpi-label">
                  Total Assets <BankOutlined style={{ color: "#10b981" }} />
                </span>
                <span className="acc-kpi-val pos">
                  {formatCurrency(netWorthSummary.totalAssets)}
                </span>
                <span className="acc-kpi-sub">Banks, cash, wallets &amp; investments</span>
              </div>

              <div className="acc-kpi-card">
                <span className="acc-kpi-label">
                  Total Liabilities <CreditCardOutlined style={{ color: "#ef4444" }} />
                </span>
                <span className="acc-kpi-val neg">
                  {formatCurrency(netWorthSummary.totalLiabilities)}
                </span>
                <span className="acc-kpi-sub">Credit cards &amp; loan balances</span>
              </div>

              <div className="acc-kpi-card">
                <span className="acc-kpi-label">
                  Credit Utilization <SafetyCertificateOutlined style={{ color: "#f59e0b" }} />
                </span>
                <span className="acc-kpi-val">
                  {netWorthSummary.creditUtilization.toFixed(1)}%
                </span>
                <span className="acc-kpi-sub">
                  {netWorthSummary.totalCreditLimit > 0
                    ? `${formatCurrency(netWorthSummary.totalCreditUsed)} of ${formatCurrency(
                        netWorthSummary.totalCreditLimit
                      )}`
                    : "No credit card limit added"}
                </span>
              </div>
            </div>

            {accounts.length === 0 ? (
              <div className="acc-panel">
                <Empty
                  description="No accounts or wallets added yet. Start with your primary Bank Account or Cash wallet!"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                >
                  <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                    <Button type="primary" icon={<BankOutlined />} onClick={() => openCreateModal("bank")}>
                      Add Bank Account
                    </Button>
                    <Button icon={<CreditCardOutlined />} onClick={() => openCreateModal("credit_card")}>
                      Add Credit Card
                    </Button>
                    <Button icon={<DollarOutlined />} onClick={() => openCreateModal("cash")}>
                      Add Cash Wallet
                    </Button>
                  </div>
                </Empty>
              </div>
            ) : (
              <>
                {/* Allocation Chart */}
                {typeBreakdown.length > 0 && (
                  <div className="acc-panel">
                    <div className="acc-panel-head">
                      <div>
                        <h3>Net Worth Breakdown</h3>
                        <span className="acc-panel-sub">
                          Live balance allocation across assets and liabilities
                        </span>
                      </div>
                      <Tag color={netWorthSummary.netWorth >= 0 ? "success" : "error"}>
                        {netWorthSummary.netWorth >= 0 ? "Positive Net Worth" : "Debt Heavy"}
                      </Tag>
                    </div>
                    <ResponsiveContainer width="100%" height={Math.max(180, typeBreakdown.length * 44)}>
                      <BarChart
                        data={typeBreakdown}
                        layout="vertical"
                        margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                        <XAxis
                          type="number"
                          tick={{ fill: axisColor, fontSize: 11 }}
                          tickFormatter={(v) => formatCompactCurrency(v)}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={110}
                          tick={{ fill: axisColor, fontSize: 12 }}
                        />
                        <RechartsTooltip
                          cursor={{
                            fill: isDark
                              ? "rgba(148, 163, 184, 0.08)"
                              : "rgba(15, 23, 42, 0.04)",
                          }}
                          formatter={(val) => [formatCurrency(val), "Balance"]}
                          labelStyle={{
                            color: isDark ? "#f8fafc" : "#0f172a",
                            fontWeight: 700,
                            marginBottom: 4,
                          }}
                          itemStyle={{
                            color: isDark ? "#93c5fd" : "#1d4ed8",
                            fontWeight: 600,
                          }}
                          contentStyle={{
                            background: isDark ? "#1e293b" : "#ffffff",
                            borderColor: isDark ? "#475569" : "#e2e8f0",
                            borderRadius: 10,
                            boxShadow: "0 10px 25px rgba(0, 0, 0, 0.25)",
                          }}
                        />
                        <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={28}>
                          {typeBreakdown.map((entry) => (
                            <Cell
                              key={entry.type}
                              fill={
                                entry.isLiability
                                  ? entry.type === "credit_card"
                                    ? "#ef4444"
                                    : "#f59e0b"
                                  : ACCOUNT_TYPE_META[entry.type]?.color || "#2563eb"
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Assets Grid */}
                <div>
                  <div className="acc-section-title">
                    <h3>Assets ({assetAccounts.length})</h3>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        Show Archived
                      </span>
                      <Switch size="small" checked={showArchived} onChange={setShowArchived} />
                    </div>
                  </div>
                  {assetAccounts.length === 0 ? (
                    <div className="acc-panel">
                      <Empty description="No asset accounts yet." image={Empty.PRESENTED_IMAGE_SIMPLE} />
                    </div>
                  ) : (
                    <div className="acc-cards-grid">{assetAccounts.map(renderAccountCard)}</div>
                  )}
                </div>

                {/* Liabilities Grid */}
                <div>
                  <div className="acc-section-title">
                    <h3>Liabilities — Credit Cards &amp; Loans ({liabilityAccounts.length})</h3>
                    <Button size="small" icon={<CreditCardOutlined />} onClick={() => openCreateModal("credit_card")}>
                      Add Card / Loan
                    </Button>
                  </div>
                  {liabilityAccounts.length === 0 ? (
                    <div className="acc-panel">
                      <Empty
                        description="No credit cards or loans tracked yet."
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      />
                    </div>
                  ) : (
                    <div className="acc-cards-grid">
                      {liabilityAccounts.map(renderAccountCard)}
                    </div>
                  )}
                </div>

                {/* Recent Internal Transfers */}
                <div className="acc-panel">
                  <div className="acc-panel-head">
                    <div>
                      <h3>Recent Internal Transfers</h3>
                      <span className="acc-panel-sub">
                        Strictly excluded from Income, Expense &amp; Budget totals
                      </span>
                    </div>
                    <Tag color="blue" icon={<SwapOutlined />}>
                      {recentTransfers.length} Recent
                    </Tag>
                  </div>
                  {recentTransfers.length === 0 ? (
                    <Empty
                      description="No internal transfers yet (e.g. Bank → Credit Card bill or Bank → Cash)."
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                    />
                  ) : (
                    <div className="acc-transfer-list">
                      {recentTransfers.map((tr) => (
                        <div key={tr.transactionId} className="acc-transfer-row">
                          <div>
                            <div className="acc-transfer-flow">
                              <span>{tr.fromAccountName}</span>
                              <ArrowRightOutlined style={{ color: "#2563eb", fontSize: 12 }} />
                              <span>{tr.toAccountName}</span>
                            </div>
                            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                              {moment(tr.date).format("DD MMM YYYY")}
                              {tr.refrence ? ` • ${tr.refrence}` : ""}
                            </span>
                          </div>
                          <strong style={{ fontVariantNumeric: "tabular-nums", fontSize: 15 }}>
                            {formatCurrency(tr.amount)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* Add / Edit Account Modal */}
        <Modal
          title={editingAccount ? "Edit Account / Wallet" : "Add Account / Wallet"}
          open={accountModalOpen}
          style={{ top: 24 }}
          onCancel={() => {
            setAccountModalOpen(false);
            setEditingAccount(null);
            accountForm.resetFields();
          }}
          destroyOnClose
          width={560}
          footer={[
            <Button
              key="cancel"
              onClick={() => {
                setAccountModalOpen(false);
                setEditingAccount(null);
                accountForm.resetFields();
              }}
            >
              Cancel
            </Button>,
            <Button
              key="save"
              type="primary"
              loading={savingAccount}
              onClick={() => accountForm.submit()}
            >
              {editingAccount ? "Save Changes" : "Create Account"}
            </Button>,
          ]}
        >
          <Form form={accountForm} layout="vertical" onFinish={handleSaveAccount}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <Form.Item
                label="Account Name"
                name="name"
                rules={[{ required: true, message: "Enter account name" }]}
              >
                <Input size="large" placeholder="e.g., HDFC Salary, Cash Wallet, ICICI Amazon" />
              </Form.Item>

              <Form.Item
                label="Account Type"
                name="type"
                rules={[{ required: true }]}
              >
                <Select
                  size="large"
                  onChange={(val) => {
                    setFormType(val);
                    setSelectedColor(ACCOUNT_TYPE_META[val]?.color || "#2563eb");
                  }}
                >
                  {Object.entries(ACCOUNT_TYPE_META).map(([key, meta]) => (
                    <Option key={key} value={key}>
                      {meta.label}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
              <Form.Item label="Institution / Bank (Optional)" name="institution">
                <Input size="large" placeholder="e.g., HDFC Bank, SBI, Zerodha" />
              </Form.Item>

              <Form.Item label="Last 4 Digits (Optional)" name="last4">
                <Input size="large" maxLength={4} placeholder="e.g., 4821" />
              </Form.Item>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <Form.Item
                label={
                  formType === "credit_card" || formType === "loan"
                    ? `Opening Debt Owed (${currencySymbol})`
                    : `Opening Balance (${currencySymbol})`
                }
                name="openingBalance"
                extra={
                  preferredCurrency !== "INR"
                    ? `Entered in ${preferredCurrency} • saved to INR ledger`
                    : undefined
                }
              >
                <InputNumber
                  min={0}
                  prefix={currencySymbol}
                  size="large"
                  style={{ width: "100%" }}
                  formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                  parser={parseCurrencyInput}
                />
              </Form.Item>

              {formType === "credit_card" && (
                <Form.Item label={`Credit Limit (${currencySymbol})`} name="creditLimit">
                  <InputNumber
                    min={0}
                    prefix={currencySymbol}
                    size="large"
                    style={{ width: "100%" }}
                    formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                    parser={parseCurrencyInput}
                  />
                </Form.Item>
              )}
            </div>

            {formType === "credit_card" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <Form.Item label="Statement / Billing Day (1–31)" name="billingDay">
                  <InputNumber min={1} max={31} size="large" style={{ width: "100%" }} placeholder="e.g., 15" />
                </Form.Item>
                <Form.Item label="Payment Due Day (1–31)" name="dueDay">
                  <InputNumber min={1} max={31} size="large" style={{ width: "100%" }} placeholder="e.g., 5" />
                </Form.Item>
              </div>
            )}

            <Form.Item label="Accent Color">
              <div className="acc-color-swatches">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    className={`acc-swatch-btn ${selectedColor === hex ? "active" : ""}`}
                    style={{ background: hex }}
                    onClick={() => setSelectedColor(hex)}
                  />
                ))}
              </div>
            </Form.Item>

            {!editingAccount && (
              <Form.Item name="isDefault" valuePropName="checked" label="Set as default account for new transactions">
                <Switch />
              </Form.Item>
            )}

            <Form.Item label="Notes (Optional)" name="notes" style={{ marginBottom: 0 }}>
              <Input.TextArea rows={2} maxLength={300} placeholder="Optional notes..." />
            </Form.Item>
          </Form>
        </Modal>

        {/* Record Internal Transfer Modal */}
        <Modal
          title={
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <SwapOutlined style={{ color: "var(--primary-color)" }} />
              Record Internal Transfer
            </span>
          }
          open={transferModalOpen}
          style={{ top: 24 }}
          onCancel={() => {
            setTransferModalOpen(false);
            transferForm.resetFields();
          }}
          destroyOnClose
          width={500}
          footer={[
            <Button key="cancel" onClick={() => setTransferModalOpen(false)}>
              Cancel
            </Button>,
            <Button
              key="transfer"
              type="primary"
              loading={savingTransfer}
              onClick={() => transferForm.submit()}
            >
              Record Transfer
            </Button>,
          ]}
        >
          <Alert
            type="info"
            showIcon
            style={{ borderRadius: 10, marginBottom: 14 }}
            message="Transfers never affect Income, Expense, or Budget totals. To pay a Credit Card bill, transfer From Bank → To Credit Card."
          />

          <Form form={transferForm} layout="vertical" onFinish={handleSaveTransfer}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Form.Item
                label="From Account"
                name="fromAccountId"
                rules={[{ required: true, message: "Select source account" }]}
              >
                <Select size="large">
                  {activeAccounts.map((a) => (
                    <Option key={a.accountId} value={a.accountId}>
                      {a.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item
                label="To Account"
                name="toAccountId"
                rules={[{ required: true, message: "Select destination account" }]}
              >
                <Select size="large">
                  {activeAccounts.map((a) => (
                    <Option key={a.accountId} value={a.accountId}>
                      {a.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Form.Item
                label={`Amount (${currencySymbol})`}
                name="amount"
                rules={[
                  { required: true, message: "Enter amount" },
                  { type: "number", min: 0.01, message: "Amount must be > 0" },
                ]}
              >
                <InputNumber
                  min={0.01}
                  prefix={currencySymbol}
                  size="large"
                  style={{ width: "100%" }}
                  placeholder="0.00"
                />
              </Form.Item>

              <Form.Item
                label="Date"
                name="date"
                rules={[{ required: true, message: "Select date" }]}
              >
                <DatePicker format="YYYY-MM-DD" size="large" style={{ width: "100%" }} />
              </Form.Item>
            </div>

            <Form.Item label="Reference (Optional)" name="refrence">
              <Input size="large" placeholder="e.g., ATM Withdrawal, CC Bill Payment" />
            </Form.Item>

            <Form.Item label="Notes (Optional)" name="description" style={{ marginBottom: 0 }}>
              <Input.TextArea rows={2} maxLength={300} placeholder="Optional details..." />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </Layout>
  );
};

export default AccountsWallets;
