import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Button,
  Tag,
  Table,
  Input,
  Select,
  Switch,
  Form,
  Popconfirm,
  Empty,
  Spin,
  Alert,
  Tooltip,
  Modal,
  message,
} from "antd";
import {
  ArrowLeftOutlined,
  PlusOutlined,
  SwapOutlined,
  UserAddOutlined,
  DashboardOutlined,
  UnorderedListOutlined,
  TeamOutlined,
  SettingOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  DeleteOutlined,
  DownloadOutlined,
  SearchOutlined,
  CrownOutlined,
  SafetyCertificateOutlined,
  LogoutOutlined,
  ArrowRightOutlined,
  ExclamationCircleOutlined,
  QrcodeOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  Legend,
} from "recharts";
import axios from "axios";
import moment from "moment";
import Layout from "../../components/Layout/Layout";
import { useTheme } from "../../contexts/ThemeContext";
import { useCurrency } from "../../contexts/CurrencyContext";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import AddEditExpenseModal from "./components/AddEditExpenseModal";
import SettleUpModal from "./components/SettleUpModal";
import UpiPayModal from "./components/UpiPayModal";
import InviteMembersModal from "./components/InviteMembersModal";
import {
  GROUP_TYPES,
  GROUP_TYPE_META,
  CURRENCY_OPTIONS,
  formatMoney,
  getBalanceLabel,
  getInitials,
  getAvatarColor,
  getCurrentUser,
  exportGroupExpensesExcel,
} from "./utils/groupHelpers";
import "./GroupExpenses.css";

const CHART_COLORS = ["#2563eb", "#059669", "#d97706", "#0284c7", "#7c3aed", "#dc2626", "#0d9488"];

const GroupWorkspace = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { isDark } = useTheme();
  useCurrency();
  const [settingsForm] = Form.useForm();

  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");

  // Modals
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [settlePrefill, setSettlePrefill] = useState(null);
  const [upiModalDebt, setUpiModalDebt] = useState(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteTypedName, setDeleteTypedName] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  // Expenses filter states
  const [expenseSearch, setExpenseSearch] = useState("");
  const [expenseStatus, setExpenseStatus] = useState("ALL");
  const [expenseCategory, setExpenseCategory] = useState("ALL");

  const currentUser = useMemo(() => getCurrentUser(), []);
  const myId = currentUser?.expenseAppUserId || currentUser?.user?.expenseAppUserId;

  const fetchGroup = useCallback(async () => {
    const user = getCurrentUser();
    if (!user?.token || !groupId) return;
    try {
      setLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/groups/${groupId}`, {
        headers: { Authorization: `Bearer ${user.token}` },
      });
      if (data.status === "success" && data.group) {
        setGroup(data.group);
        settingsForm.setFieldsValue({
          groupName: data.group.groupName,
          description: data.group.description || "",
          groupType: data.group.groupType,
          currency: data.group.currency || "INR",
          defaultSplitMethod: data.group.defaultSplitMethod || "Equal",
          allowMemberAddExpense: data.group.settings?.allowMemberAddExpense ?? true,
          requireApprovalForExpense:
            data.group.settings?.requireApprovalForExpense ?? false,
        });
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to load group.");
      if (err.response?.status === 404 || err.response?.status === 403) {
        navigate("/user/groups");
      }
    } finally {
      setLoading(false);
    }
  }, [groupId, navigate, settingsForm]);

  useEffect(() => {
    fetchGroup();
  }, [fetchGroup]);

  const myRole = group?.myRole || (group?.createdBy === myId ? "Owner" : "Member");
  const isOwner = myRole === "Owner";
  const isAdmin = myRole === "Owner" || myRole === "Admin";
  const canAddExpense =
    isAdmin || (group?.settings?.allowMemberAddExpense ?? true);
  const currency = group?.currency || "INR";

  const expenseCategories = useMemo(() => {
    const set = new Set((group?.expenses || []).map((e) => e.category).filter(Boolean));
    return Array.from(set).sort();
  }, [group]);

  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return (group?.expenses || []).filter((e) => {
      if (expenseStatus === "UNSETTLED" && (e.isSettled || e.requiresApproval)) return false;
      if (expenseStatus === "SETTLED" && !e.isSettled) return false;
      if (expenseStatus === "PENDING" && !e.requiresApproval) return false;
      if (expenseCategory !== "ALL" && e.category !== expenseCategory) return false;
      if (!q) return true;
      return [e.expenseName, e.category, e.paidBy?.name, e.description].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
    });
  }, [group, expenseSearch, expenseStatus, expenseCategory]);

  // Actions
  const handleApproveExpense = async (expenseId) => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/groups/expenses/${expenseId}/approve`,
        {},
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success("Expense approved!");
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to approve expense.");
    }
  };

  const handleToggleExpenseSettled = async (expense) => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/groups/expenses/${expense.expenseId}`,
        { isSettled: !expense.isSettled },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success(expense.isSettled ? "Marked as unsettled." : "Marked as settled!");
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to update expense.");
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.delete(
        `${BASE_URL}/api/v1/groups/expenses/${expenseId}`,
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success("Expense deleted.");
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to delete expense.");
    }
  };

  const handleUpdateSettlementStatus = async (settlementId, status) => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/groups/settlements/${settlementId}`,
        { status },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success(`Settlement marked ${status}.`);
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to update settlement.");
    }
  };

  const handleDeleteSettlement = async (settlementId) => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.delete(
        `${BASE_URL}/api/v1/groups/settlements/${settlementId}`,
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success("Settlement removed.");
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to remove settlement.");
    }
  };

  const handleChangeMemberRole = async (memberId, nextRole) => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/groups/${groupId}/members/${memberId}/role`,
        { role: nextRole },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to change role.");
    }
  };

  const handleRemoveMember = async (memberId) => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.delete(
        `${BASE_URL}/api/v1/groups/${groupId}/members/${memberId}`,
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to remove member.");
    }
  };

  const handleLeaveGroup = async () => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/groups/${groupId}/leave`,
        {},
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        navigate("/user/groups");
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to leave group.");
    }
  };

  const handleSaveSettings = async (values) => {
    const user = getCurrentUser();
    try {
      setSavingSettings(true);
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/groups/${groupId}`,
        {
          groupName: values.groupName.trim(),
          description: (values.description || "").trim(),
          groupType: values.groupType,
          currency: values.currency,
          defaultSplitMethod: values.defaultSplitMethod,
          settings: {
            allowMemberAddExpense: values.allowMemberAddExpense,
            requireApprovalForExpense: values.requireApprovalForExpense,
          },
        },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success("Group settings saved!");
        fetchGroup();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteGroup = async () => {
    const user = getCurrentUser();
    try {
      const { data } = await axios.delete(`${BASE_URL}/api/v1/groups/${groupId}`, {
        headers: { Authorization: `Bearer ${user.token}` },
      });
      if (data.status === "success") {
        message.success("Group permanently deleted.");
        navigate("/user/groups");
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to delete group.");
    }
  };

  const openQuickSettle = (debt = null) => {
    if (debt) {
      setSettlePrefill({
        fromUserId: debt.fromUser.expenseAppUserId,
        toUserId: debt.toUser.expenseAppUserId,
        amount: debt.amount,
      });
    } else {
      setSettlePrefill(null);
    }
    setSettleModalOpen(true);
  };

  const expenseColumns = [
    {
      title: "Date",
      dataIndex: "date",
      key: "date",
      width: 112,
      render: (d) => (
        <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
          {d ? moment(d).format("DD MMM YY") : "—"}
        </span>
      ),
    },
    {
      title: "Expense",
      key: "expense",
      render: (_, r) => (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <strong style={{ color: "var(--text-primary)" }}>{r.expenseName}</strong>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {r.category} &bull; {r.splitMethod} split
          </span>
        </div>
      ),
    },
    {
      title: "Paid By",
      key: "paidBy",
      width: 155,
      render: (_, r) => (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <strong style={{ color: "var(--text-primary)" }}>
            {r.paidBy?.expenseAppUserId === myId ? "You" : r.paidBy?.name || "Member"}
          </strong>
          <span style={{ fontSize: 12, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
            {formatMoney(r.amount, currency)}
          </span>
        </div>
      ),
    },
    {
      title: "Your Share",
      key: "myShare",
      width: 120,
      render: (_, r) => {
        const mySplit = (r.splits || []).find((s) => s.expenseAppUserId === myId);
        if (!mySplit) return <span style={{ color: "var(--text-secondary)" }}>—</span>;
        return (
          <strong style={{ fontVariantNumeric: "tabular-nums", color: "var(--text-primary)" }}>
            {formatMoney(mySplit.amount, currency)}
          </strong>
        );
      },
    },
    {
      title: "Status",
      key: "status",
      width: 135,
      render: (_, r) =>
        r.requiresApproval ? (
          <Tag color="warning" icon={<ClockCircleOutlined />}>
            Pending Approval
          </Tag>
        ) : r.isSettled ? (
          <Tag color="success" icon={<CheckCircleOutlined />}>
            Settled
          </Tag>
        ) : (
          <Tag color="processing">Unsettled</Tag>
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 165,
      render: (_, r) => {
        const canEdit = isAdmin || r.addedBy === myId;
        const canMarkSettled = canEdit || r.paidBy?.expenseAppUserId === myId;
        return (
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {r.requiresApproval && isAdmin && (
              <Tooltip title="Approve expense">
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  onClick={() => handleApproveExpense(r.expenseId)}
                />
              </Tooltip>
            )}
            {canMarkSettled && !r.requiresApproval && (
              <Tooltip title={r.isSettled ? "Reopen expense" : "Mark settled"}>
                <Button
                  size="small"
                  icon={<CheckCircleOutlined style={{ color: r.isSettled ? "var(--secondary-color)" : undefined }} />}
                  onClick={() => handleToggleExpenseSettled(r)}
                />
              </Tooltip>
            )}
            {canEdit && (
              <>
                <Tooltip title="Edit">
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setEditingExpense(r);
                      setExpenseModalOpen(true);
                    }}
                  />
                </Tooltip>
                <Popconfirm
                  title="Delete this expense?"
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => handleDeleteExpense(r.expenseId)}
                >
                  <Tooltip title="Delete">
                    <Button size="small" danger icon={<DeleteOutlined />} />
                  </Tooltip>
                </Popconfirm>
              </>
            )}
          </div>
        );
      },
    },
  ];

  const settlementColumns = [
    {
      title: "Date",
      key: "date",
      width: 120,
      render: (_, r) => (
        <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
          {moment(r.settledAt || r.createdAt).format("DD MMM YY")}
        </span>
      ),
    },
    {
      title: "Payment",
      key: "flow",
      render: (_, r) => (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          <strong style={{ color: "var(--text-primary)" }}>{r.fromUser?.name}</strong>
          <ArrowRightOutlined style={{ fontSize: 11, color: "var(--text-secondary)" }} />
          <strong style={{ color: "var(--text-primary)" }}>{r.toUser?.name}</strong>
          {r.notes && (
            <span style={{ fontSize: 12, color: "var(--text-secondary)", width: "100%" }}>
              {r.notes}
            </span>
          )}
        </div>
      ),
    },
    {
      title: "Amount",
      dataIndex: "amount",
      key: "amount",
      width: 120,
      render: (a) => (
        <strong style={{ color: "var(--secondary-color)", fontVariantNumeric: "tabular-nums" }}>
          {formatMoney(a, currency)}
        </strong>
      ),
    },
    {
      title: "Method",
      dataIndex: "paymentMethod",
      key: "paymentMethod",
      width: 120,
      render: (pm) => <Tag>{pm || "—"}</Tag>,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 115,
      render: (s) => {
        const color = s === "Completed" ? "success" : s === "Cancelled" ? "default" : "warning";
        return <Tag color={color}>{s}</Tag>;
      },
    },
    {
      title: "Actions",
      key: "actions",
      width: 150,
      render: (_, r) => {
        const canAct =
          isAdmin ||
          r.fromUser?.expenseAppUserId === myId ||
          r.toUser?.expenseAppUserId === myId;
        if (!canAct) return null;
        return (
          <div style={{ display: "flex", gap: 6 }}>
            {r.status === "Pending" && (
              <Button
                size="small"
                type="primary"
                onClick={() => handleUpdateSettlementStatus(r.settlementId, "Completed")}
              >
                Complete
              </Button>
            )}
            <Popconfirm
              title="Remove this settlement?"
              okText="Remove"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDeleteSettlement(r.settlementId)}
            >
              <Button size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </div>
        );
      },
    },
  ];

  if (loading && !group) {
    return (
      <Layout>
        <div className="grp-page">
          <div className="grp-surface-card" style={{ textAlign: "center", padding: "80px 0" }}>
            <Spin size="large" tip="Loading group workspace..." />
          </div>
        </div>
      </Layout>
    );
  }

  if (!group) return null;

  const meta = GROUP_TYPE_META[group.groupType] || GROUP_TYPE_META.Other;
  const balInfo = getBalanceLabel(group.userBalance?.balance, currency);
  const members = (group.members || []).filter((m) => m.isActive !== false);
  const balancesMap = {};
  (group.balances || []).forEach((b) => {
    balancesMap[b.expenseAppUserId] = b;
  });
  const pendingApprovalCount = (group.expenses || []).filter((e) => e.requiresApproval).length;

  return (
    <Layout>
      <div className="grp-page">
        <button
          type="button"
          className="grp-back-link"
          onClick={() => navigate("/user/groups")}
        >
          <ArrowLeftOutlined /> Back to All Groups
        </button>

        {/* Full-Width Group Hero Header */}
        <div className="grp-hero">
          <div className="grp-hero-left">
            <div className="grp-hero-badges">
              <span
                className="grp-type-badge"
                style={{ background: "rgba(59, 130, 246, 0.22)", color: "#93c5fd" }}
              >
                <TeamOutlined /> {meta.label}
              </span>
              <span
                className="grp-type-badge"
                style={{ background: "rgba(255, 255, 255, 0.12)", color: "#e2e8f0" }}
              >
                {members.length} Member{members.length === 1 ? "" : "s"} &bull; {currency}
              </span>
              <span className={`grp-hero-balance-pill ${balInfo.tone}`}>
                {balInfo.tone === "settled" && <CheckCircleOutlined />}
                {balInfo.text}
              </span>
            </div>
            <h1 className="grp-hero-title">{group.groupName}</h1>
            {group.description && <p className="grp-hero-desc">{group.description}</p>}
          </div>

          <div className="grp-hero-actions">
            {canAddExpense && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                size="large"
                style={{ borderRadius: 10, fontWeight: 600 }}
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseModalOpen(true);
                }}
              >
                Add Expense
              </Button>
            )}
            <button
              type="button"
              className="grp-hero-ghost-btn"
              onClick={() => openQuickSettle(null)}
            >
              <SwapOutlined /> Settle Up
            </button>
            {isAdmin && (
              <button
                type="button"
                className="grp-hero-ghost-btn"
                onClick={() => setInviteOpen(true)}
              >
                <UserAddOutlined /> Invite
              </button>
            )}
          </div>
        </div>

        {/* Clean 5-Tab Workspace Navigation */}
        <div className="grp-tabs-bar">
          <button
            type="button"
            className={`grp-tab-btn ${activeTab === "overview" ? "active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            <DashboardOutlined /> Overview
          </button>
          <button
            type="button"
            className={`grp-tab-btn ${activeTab === "expenses" ? "active" : ""}`}
            onClick={() => setActiveTab("expenses")}
          >
            <UnorderedListOutlined /> Expenses ({group.expenses?.length || 0})
            {pendingApprovalCount > 0 && (
              <Tag color="warning" style={{ margin: 0, marginLeft: 2 }}>
                {pendingApprovalCount}
              </Tag>
            )}
          </button>
          <button
            type="button"
            className={`grp-tab-btn ${activeTab === "balances" ? "active" : ""}`}
            onClick={() => setActiveTab("balances")}
          >
            <SwapOutlined /> Balances &amp; Settle
          </button>
          <button
            type="button"
            className={`grp-tab-btn ${activeTab === "members" ? "active" : ""}`}
            onClick={() => setActiveTab("members")}
          >
            <TeamOutlined /> Members ({members.length})
          </button>
          <button
            type="button"
            className={`grp-tab-btn ${activeTab === "settings" ? "active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            <SettingOutlined /> Settings
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <>
            <div className="grp-kpi-grid">
              <div className="grp-kpi-card">
                <span className="grp-kpi-label">Total Group Spend</span>
                <span className="grp-kpi-value">
                  {formatMoney(group.stats?.totalExpenses || 0, currency)}
                </span>
                <span className="grp-kpi-sub">
                  {group.stats?.totalExpenseCount || 0} total entries
                </span>
              </div>
              <div className="grp-kpi-card">
                <span className="grp-kpi-label">You Paid (Unsettled)</span>
                <span className="grp-kpi-value">
                  {formatMoney(group.userBalance?.totalPaid || 0, currency)}
                </span>
                <span className="grp-kpi-sub">Out-of-pocket spend</span>
              </div>
              <div className="grp-kpi-card">
                <span className="grp-kpi-label">Your Share (Unsettled)</span>
                <span className="grp-kpi-value">
                  {formatMoney(group.userBalance?.totalOwed || 0, currency)}
                </span>
                <span className="grp-kpi-sub">Assigned from splits</span>
              </div>
              <div className="grp-kpi-card">
                <span className="grp-kpi-label">Your Net Balance</span>
                <span className={`grp-kpi-value ${balInfo.tone}`}>
                  {formatMoney(Math.abs(group.userBalance?.balance || 0), currency)}
                </span>
                <span className="grp-kpi-sub">{balInfo.text}</span>
              </div>
            </div>

            <div className="grp-two-col">
              {/* Simplified Debt Action Cards */}
              <div className="grp-surface-card">
                <div className="grp-toolbar" style={{ marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                  <h3 className="grp-section-title" style={{ margin: 0 }}>
                    <SwapOutlined style={{ color: "var(--primary-color)" }} />
                    Who Owes Whom
                  </h3>
                  {group.stats?.transfersSaved > 0 && (
                    <span
                      className="grp-simplified-pill"
                      title={`Simplified from ${group.stats.rawDebtsCount} direct IOUs down to ${group.stats.simplifiedCount} transfers`}
                    >
                      <ThunderboltOutlined />
                      {group.stats.transfersSaved} transfer
                      {group.stats.transfersSaved > 1 ? "s" : ""} saved
                    </span>
                  )}
                </div>
                {(group.suggestedSettlements || []).length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Everyone is completely settled up!"
                  />
                ) : (
                  <div className="grp-debt-list">
                    {group.suggestedSettlements.map((debt, idx) => (
                      <div key={idx} className="grp-debt-row">
                        <div className="grp-debt-flow">
                          <strong>{debt.fromUser.name}</strong>
                          <ArrowRightOutlined style={{ fontSize: 12, color: "var(--text-secondary)" }} />
                          <strong>{debt.toUser.name}</strong>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span className="grp-debt-amount">
                            {formatMoney(debt.amount, currency)}
                          </span>
                          {currency === "INR" && (
                            <Button
                              size="small"
                              icon={<QrcodeOutlined />}
                              onClick={() => setUpiModalDebt(debt)}
                              style={{ borderColor: "#10b981", color: "#059669" }}
                            >
                              UPI QR
                            </Button>
                          )}
                          <Button
                            size="small"
                            type="primary"
                            onClick={() => openQuickSettle(debt)}
                          >
                            Settle
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Spend by Category Donut Chart */}
              <div className="grp-surface-card">
                <h3 className="grp-section-title">Spend by Category</h3>
                {(group.categoryTotals || []).length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Add an expense to see category insights."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height={230}>
                    <PieChart>
                      <Pie
                        data={group.categoryTotals}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {group.categoryTotals.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        formatter={(val) => formatMoney(val, currency)}
                        contentStyle={{
                          background: isDark ? "#11151c" : "#ffffff",
                          borderColor: isDark ? "#242c3a" : "#e2e8f0",
                          borderRadius: 10,
                          color: isDark ? "#e6e8eb" : "#0f172a",
                        }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Recent Expenses Table */}
            <div className="grp-surface-card">
              <div className="grp-toolbar" style={{ marginBottom: 14 }}>
                <h3 className="grp-section-title" style={{ margin: 0 }}>
                  Recent Expenses
                </h3>
                <Button
                  type="link"
                  size="small"
                  onClick={() => setActiveTab("expenses")}
                >
                  View All Expenses <ArrowRightOutlined />
                </Button>
              </div>
              <Table
                columns={expenseColumns}
                dataSource={(group.expenses || []).slice(0, 5)}
                rowKey="expenseId"
                pagination={false}
                scroll={{ x: 680 }}
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="No expenses recorded in this group yet."
                    />
                  ),
                }}
              />
            </div>
          </>
        )}

        {/* TAB 2: EXPENSES */}
        {activeTab === "expenses" && (
          <div className="grp-surface-card">
            <div className="grp-toolbar" style={{ marginBottom: 16 }}>
              <div className="grp-toolbar-left">
                <Input
                  placeholder="Search expenses or payer..."
                  allowClear
                  prefix={<SearchOutlined />}
                  value={expenseSearch}
                  onChange={(e) => setExpenseSearch(e.target.value)}
                  style={{ width: 230 }}
                />
                <Select
                  value={expenseStatus}
                  onChange={setExpenseStatus}
                  style={{ width: 150 }}
                >
                  <Select.Option value="ALL">All Status</Select.Option>
                  <Select.Option value="UNSETTLED">Unsettled</Select.Option>
                  <Select.Option value="SETTLED">Settled</Select.Option>
                  <Select.Option value="PENDING">Pending Approval</Select.Option>
                </Select>
                <Select
                  value={expenseCategory}
                  onChange={setExpenseCategory}
                  style={{ width: 160 }}
                >
                  <Select.Option value="ALL">All Categories</Select.Option>
                  {expenseCategories.map((c) => (
                    <Select.Option key={c} value={c}>
                      {c}
                    </Select.Option>
                  ))}
                </Select>
              </div>
              <div className="grp-toolbar-right">
                <Button
                  icon={<DownloadOutlined />}
                  disabled={filteredExpenses.length === 0}
                  onClick={() => {
                    if (exportGroupExpensesExcel(group, filteredExpenses)) {
                      message.success("Expenses exported to Excel!");
                    }
                  }}
                >
                  Export
                </Button>
                {canAddExpense && (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      setEditingExpense(null);
                      setExpenseModalOpen(true);
                    }}
                  >
                    Add Expense
                  </Button>
                )}
              </div>
            </div>

            <Table
              columns={expenseColumns}
              dataSource={filteredExpenses}
              rowKey="expenseId"
              scroll={{ x: 740 }}
              pagination={{ pageSize: 10, showTotal: (t) => `${t} expenses` }}
              expandable={{
                expandedRowRender: (record) => (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "4px 8px" }}>
                    {(record.splits || []).map((s) => (
                      <Tag key={s.expenseAppUserId} color={s.isPaid ? "success" : "default"}>
                        {s.name}: {formatMoney(s.amount, currency)}
                        {record.splitMethod === "Percentage" ? ` (${s.percentage}%)` : ""}
                      </Tag>
                    ))}
                    {record.description && (
                      <div style={{ width: "100%", fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                        Note: {record.description}
                      </div>
                    )}
                  </div>
                ),
              }}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No expenses match your filters."
                  />
                ),
              }}
            />
          </div>
        )}

        {/* TAB 3: BALANCES & SETTLE */}
        {activeTab === "balances" && (
          <>
            <div className="grp-two-col">
              {/* Member Balances */}
              <div className="grp-surface-card">
                <h3 className="grp-section-title">Member Balances</h3>
                <div className="grp-member-list">
                  {(group.balances || []).map((b) => {
                    const info = getBalanceLabel(b.balance, currency);
                    return (
                      <div key={b.expenseAppUserId} className="grp-balance-row">
                        <div className="grp-balance-row-top">
                          <div className="grp-member-info">
                            <span
                              className="grp-member-avatar"
                              style={{ width: 34, height: 34, background: getAvatarColor(b.expenseAppUserId) }}
                            >
                              {getInitials(b.name)}
                            </span>
                            <div className="grp-member-text">
                              <strong style={{ color: "var(--text-primary)", fontSize: "0.9rem" }}>
                                {b.name} {b.expenseAppUserId === myId ? "(You)" : ""}
                              </strong>
                              <span className="grp-member-email">{b.email}</span>
                            </div>
                          </div>
                          <span className={`grp-balance-chip ${info.tone}`}>{info.short}</span>
                        </div>
                        <div className="grp-balance-meta">
                          <span>Paid: {formatMoney(b.totalPaid, currency)}</span>
                          <span>Share: {formatMoney(b.totalOwed, currency)}</span>
                          {(b.settledSent > 0 || b.settledReceived > 0) && (
                            <span>
                              Settled: +{formatMoney(b.settledSent, currency)} / -
                              {formatMoney(b.settledReceived, currency)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Simplified Payment Suggestions */}
              <div className="grp-surface-card">
                <div className="grp-toolbar" style={{ marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <h3 className="grp-section-title" style={{ margin: 0 }}>
                      Suggested Payments
                    </h3>
                    {group.stats?.transfersSaved > 0 && (
                      <span
                        className="grp-simplified-pill"
                        title={`Simplified from ${group.stats.rawDebtsCount} direct IOUs down to ${group.stats.simplifiedCount} transfers`}
                      >
                        <ThunderboltOutlined />
                        {group.stats.simplifiedCount} instead of {group.stats.rawDebtsCount}
                      </span>
                    )}
                  </div>
                  <Button size="small" type="primary" onClick={() => openQuickSettle(null)}>
                    Custom Payment
                  </Button>
                </div>
                {(group.suggestedSettlements || []).length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="All balances are settled! Nothing owed."
                  />
                ) : (
                  <div className="grp-debt-list">
                    {group.suggestedSettlements.map((debt, idx) => (
                      <div key={idx} className="grp-debt-row">
                        <div className="grp-debt-flow">
                          <strong>{debt.fromUser.name}</strong>
                          <ArrowRightOutlined style={{ fontSize: 12, color: "var(--text-secondary)" }} />
                          <strong>{debt.toUser.name}</strong>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span className="grp-debt-amount">
                            {formatMoney(debt.amount, currency)}
                          </span>
                          {currency === "INR" && (
                            <Button
                              size="small"
                              icon={<QrcodeOutlined />}
                              onClick={() => setUpiModalDebt(debt)}
                              style={{ borderColor: "#10b981", color: "#059669" }}
                            >
                              UPI QR
                            </Button>
                          )}
                          <Button
                            size="small"
                            type="primary"
                            onClick={() => openQuickSettle(debt)}
                          >
                            Record Payment
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Settlement History */}
            <div className="grp-surface-card">
              <h3 className="grp-section-title">
                Settlement History ({group.settlements?.length || 0})
              </h3>
              <Table
                columns={settlementColumns}
                dataSource={group.settlements || []}
                rowKey="settlementId"
                scroll={{ x: 680 }}
                pagination={{ pageSize: 8 }}
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="No settlements recorded yet."
                    />
                  ),
                }}
              />
            </div>
          </>
        )}

        {/* TAB 4: MEMBERS */}
        {activeTab === "members" && (
          <div className="grp-surface-card">
            <div className="grp-toolbar" style={{ marginBottom: 16 }}>
              <h3 className="grp-section-title" style={{ margin: 0 }}>
                Group Members ({members.length})
              </h3>
              <div className="grp-toolbar-right">
                {!isOwner && (
                  <Popconfirm
                    title="Leave this group?"
                    description="You can only leave when your balance is completely settled."
                    okText="Leave Group"
                    okButtonProps={{ danger: true }}
                    onConfirm={handleLeaveGroup}
                  >
                    <Button danger icon={<LogoutOutlined />}>
                      Leave Group
                    </Button>
                  </Popconfirm>
                )}
                {isAdmin && (
                  <Button
                    type="primary"
                    icon={<UserAddOutlined />}
                    onClick={() => setInviteOpen(true)}
                  >
                    Invite Members
                  </Button>
                )}
              </div>
            </div>

            <div className="grp-member-list">
              {members.map((m) => {
                const mBal = balancesMap[m.expenseAppUserId]?.balance || 0;
                const info = getBalanceLabel(mBal, currency);
                const isMemberOwner = m.role === "Owner" || group.createdBy === m.expenseAppUserId;
                return (
                  <div key={m.expenseAppUserId} className="grp-member-row">
                    <div className="grp-member-info">
                      <span
                        className="grp-member-avatar"
                        style={{ background: getAvatarColor(m.expenseAppUserId || m.email) }}
                      >
                        {getInitials(m.name)}
                      </span>
                      <div className="grp-member-text">
                        <span className="grp-member-name">
                          {m.name} {m.expenseAppUserId === myId ? "(You)" : ""}
                          <Tag
                            color={
                              isMemberOwner
                                ? "gold"
                                : m.role === "Admin"
                                ? "blue"
                                : "default"
                            }
                            icon={
                              isMemberOwner ? (
                                <CrownOutlined />
                              ) : m.role === "Admin" ? (
                                <SafetyCertificateOutlined />
                              ) : null
                            }
                            style={{ margin: 0 }}
                          >
                            {isMemberOwner ? "Owner" : m.role}
                          </Tag>
                        </span>
                        <span className="grp-member-email">{m.email}</span>
                      </div>
                    </div>

                    <div className="grp-member-right">
                      <span className={`grp-balance-chip ${info.tone}`}>{info.short}</span>

                      {isOwner && !isMemberOwner && (
                        <Select
                          size="small"
                          value={m.role}
                          style={{ width: 105 }}
                          onChange={(val) => handleChangeMemberRole(m.expenseAppUserId, val)}
                        >
                          <Select.Option value="Admin">Admin</Select.Option>
                          <Select.Option value="Member">Member</Select.Option>
                        </Select>
                      )}

                      {isAdmin && !isMemberOwner && m.expenseAppUserId !== myId && (
                        <Popconfirm
                          title={`Remove ${m.name}?`}
                          description="Members with unsettled balances cannot be removed."
                          okText="Remove"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => handleRemoveMember(m.expenseAppUserId)}
                        >
                          <Button size="small" danger icon={<DeleteOutlined />}>
                            Remove
                          </Button>
                        </Popconfirm>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: SETTINGS */}
        {activeTab === "settings" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="grp-surface-card">
              <h3 className="grp-section-title">Group Settings &amp; Permissions</h3>
              {!isAdmin && (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16, borderRadius: 10 }}
                  message="View-only settings"
                  description="Only group owners and admins can modify group settings."
                />
              )}

              <Form
                form={settingsForm}
                layout="vertical"
                onFinish={handleSaveSettings}
                disabled={!isAdmin}
              >
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
                  <Form.Item name="groupName" label="Group Name" rules={[{ required: true }]}>
                    <Input size="large" maxLength={100} />
                  </Form.Item>
                  <Form.Item name="groupType" label="Group Type" rules={[{ required: true }]}>
                    <Select size="large">
                      {GROUP_TYPES.map((t) => (
                        <Select.Option key={t} value={t}>
                          {t}
                        </Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                  <Form.Item name="currency" label="Currency" rules={[{ required: true }]}>
                    <Select size="large">
                      {CURRENCY_OPTIONS.map((c) => (
                        <Select.Option key={c.code} value={c.code}>
                          {c.label}
                        </Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                  <Form.Item name="defaultSplitMethod" label="Default Split Method">
                    <Select size="large">
                      <Select.Option value="Equal">Equal</Select.Option>
                      <Select.Option value="Exact">Exact</Select.Option>
                      <Select.Option value="Percentage">Percentage</Select.Option>
                      <Select.Option value="Custom">Custom</Select.Option>
                    </Select>
                  </Form.Item>
                </div>

                <Form.Item name="description" label="Description">
                  <Input.TextArea rows={2} maxLength={500} showCount />
                </Form.Item>

                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
                  <div className="grp-setting-row">
                    <div>
                      <strong>Allow members to add expenses</strong>
                      <span>When off, only owners and admins can log expenses.</span>
                    </div>
                    <Form.Item name="allowMemberAddExpense" valuePropName="checked" noStyle>
                      <Switch />
                    </Form.Item>
                  </div>
                  <div className="grp-setting-row">
                    <div>
                      <strong>Require admin approval for member expenses</strong>
                      <span>New expenses by regular members require approval before settling.</span>
                    </div>
                    <Form.Item name="requireApprovalForExpense" valuePropName="checked" noStyle>
                      <Switch />
                    </Form.Item>
                  </div>
                </div>

                {isAdmin && (
                  <Button type="primary" htmlType="submit" loading={savingSettings}>
                    Save Group Settings
                  </Button>
                )}
              </Form>
            </div>

            {isOwner && (
              <div className="grp-danger-zone">
                <div>
                  <h4>Danger Zone — Delete Group</h4>
                  <p>
                    Permanently deletes <strong>{group.groupName}</strong> along with all
                    associated expenses and settlement records. This cannot be undone.
                  </p>
                </div>
                <Button
                  danger
                  type="primary"
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    setDeleteTypedName("");
                    setDeleteConfirmOpen(true);
                  }}
                >
                  Delete Group
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <AddEditExpenseModal
        open={expenseModalOpen}
        group={group}
        editingExpense={editingExpense}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSaved={fetchGroup}
      />

      <SettleUpModal
        open={settleModalOpen}
        group={group}
        prefill={settlePrefill}
        onClose={() => {
          setSettleModalOpen(false);
          setSettlePrefill(null);
        }}
        onSaved={fetchGroup}
      />

      <UpiPayModal
        open={Boolean(upiModalDebt)}
        group={group}
        debt={upiModalDebt}
        onClose={() => setUpiModalDebt(null)}
        onSettled={fetchGroup}
      />

      <InviteMembersModal
        open={inviteOpen}
        group={group}
        onClose={() => setInviteOpen(false)}
        onAdded={fetchGroup}
      />

      <Modal
        title={
          <span style={{ color: "var(--danger-color)", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <ExclamationCircleOutlined /> Delete Group Permanently
          </span>
        }
        open={deleteConfirmOpen}
        onCancel={() => setDeleteConfirmOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setDeleteConfirmOpen(false)}>
            Cancel
          </Button>,
          <Button
            key="delete"
            type="primary"
            danger
            disabled={deleteTypedName.trim() !== group.groupName.trim()}
            onClick={handleDeleteGroup}
          >
            Permanently Delete
          </Button>,
        ]}
        width={480}
      >
        <p style={{ color: "var(--text-primary)", marginBottom: 10 }}>
          Type <strong>{group.groupName}</strong> to confirm permanent deletion of this
          group, all {group.expenses?.length || 0} expenses, and all{" "}
          {group.settlements?.length || 0} settlements.
        </p>
        <Input
          value={deleteTypedName}
          onChange={(e) => setDeleteTypedName(e.target.value)}
          placeholder={group.groupName}
          size="large"
        />
      </Modal>
    </Layout>
  );
};

export default GroupWorkspace;
