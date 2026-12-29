import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Input,
  Empty,
  Spin,
  Popconfirm,
  Tooltip,
  Tag,
  message,
} from "antd";
import {
  PlusOutlined,
  TeamOutlined,
  SearchOutlined,
  ArrowRightOutlined,
  DeleteOutlined,
  WalletOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  SwapOutlined,
} from "@ant-design/icons";
import axios from "axios";
import Layout from "../../components/Layout/Layout";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import CreateGroupModal from "./components/CreateGroupModal";
import SettleUpModal from "./components/SettleUpModal";
import {
  GROUP_TYPES,
  GROUP_TYPE_META,
  formatMoney,
  getBalanceLabel,
  getInitials,
  getAvatarColor,
  getCurrentUser,
} from "./utils/groupHelpers";
import { useCurrency } from "../../contexts/CurrencyContext";
import "./GroupExpenses.css";

const GroupsDirectory = () => {
  const { preferredCurrency } = useCurrency();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState([]);
  const [summary, setSummary] = useState({
    totalGroups: 0,
    totalSpend: 0,
    youOwe: 0,
    youAreOwed: 0,
    netBalance: 0,
  });

  const [searchText, setSearchText] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [settleTarget, setSettleTarget] = useState(null);

  const user = useMemo(() => getCurrentUser(), []);
  const myId = user?.expenseAppUserId || user?.user?.expenseAppUserId;

  const fetchGroups = useCallback(async () => {
    const current = getCurrentUser();
    if (!current?.token) return;
    try {
      setLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/groups/all`, {
        headers: { Authorization: `Bearer ${current.token}` },
      });
      if (data.status === "success") {
        setGroups(data.groups || []);
        setSummary(
          data.summary || {
            totalGroups: (data.groups || []).length,
            totalSpend: 0,
            youOwe: 0,
            youAreOwed: 0,
            netBalance: 0,
          }
        );
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to load groups.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const filteredGroups = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return groups.filter((g) => {
      if (typeFilter !== "ALL" && g.groupType !== typeFilter) return false;
      if (!q) return true;
      return [
        g.groupName,
        g.description,
        g.groupType,
        ...(g.members || []).map((m) => m.name),
      ].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [groups, searchText, typeFilter]);

  const handleDeleteGroup = async (groupId, groupName) => {
    const current = getCurrentUser();
    if (!current?.token) return;
    try {
      const { data } = await axios.delete(`${BASE_URL}/api/v1/groups/${groupId}`, {
        headers: { Authorization: `Bearer ${current.token}` },
      });
      if (data.status === "success") {
        message.success(`Deleted "${groupName}".`);
        fetchGroups();
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to delete group.");
    }
  };

  return (
    <Layout>
      <div className="grp-page">
        {/* Aggregate KPI Summary Row */}
        <div className="grp-kpi-grid">
          <div className="grp-kpi-card primary">
            <span className="grp-kpi-label">
              <TeamOutlined /> Active Groups
            </span>
            <span className="grp-kpi-value">{summary.totalGroups}</span>
            <span className="grp-kpi-sub">Shared trips, rooms &amp; circles</span>
          </div>

          <div className="grp-kpi-card">
            <span className="grp-kpi-label">
              <WalletOutlined /> Total Shared Spend
            </span>
            <span className="grp-kpi-value">{formatMoney(summary.totalSpend, "INR")}</span>
            <span className="grp-kpi-sub">Combined across active groups</span>
          </div>

          <div className="grp-kpi-card">
            <span className="grp-kpi-label">
              <ArrowDownOutlined /> You Owe
            </span>
            <span className={`grp-kpi-value ${summary.youOwe > 0 ? "owe" : ""}`}>
              {formatMoney(summary.youOwe, "INR")}
            </span>
            <span className="grp-kpi-sub">Pending payouts to members</span>
          </div>

          <div className="grp-kpi-card">
            <span className="grp-kpi-label">
              <ArrowUpOutlined /> You Are Owed
            </span>
            <span className={`grp-kpi-value ${summary.youAreOwed > 0 ? "owed" : ""}`}>
              {formatMoney(summary.youAreOwed, "INR")}
            </span>
            <span className="grp-kpi-sub">Pending reimbursements</span>
          </div>
        </div>

        {/* Search, Type Filter Pills & Create CTA */}
        <div className="grp-surface-card">
          <div className="grp-toolbar">
            <div className="grp-filter-pills">
              <button
                type="button"
                className={`grp-pill ${typeFilter === "ALL" ? "active" : ""}`}
                onClick={() => setTypeFilter("ALL")}
              >
                All ({groups.length})
              </button>
              {GROUP_TYPES.map((t) => {
                const count = groups.filter((g) => g.groupType === t).length;
                return (
                  <button
                    key={t}
                    type="button"
                    className={`grp-pill ${typeFilter === t ? "active" : ""}`}
                    onClick={() => setTypeFilter(t)}
                  >
                    {t}
                    {count > 0 ? ` (${count})` : ""}
                  </button>
                );
              })}
            </div>

            <div className="grp-toolbar-right">
              <Input
                placeholder="Search groups or members..."
                allowClear
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{ width: 230 }}
              />
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setCreateOpen(true)}
                size="middle"
                style={{ fontWeight: 600, borderRadius: 9 }}
              >
                Create Group
              </Button>
            </div>
          </div>
        </div>

        {/* Groups Grid */}
        {loading ? (
          <div className="grp-surface-card" style={{ textAlign: "center", padding: "64px 0" }}>
            <Spin size="large" tip="Loading your groups & live balances..." />
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="grp-surface-card" style={{ textAlign: "center", padding: "48px 20px" }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                groups.length === 0
                  ? "No groups yet — create your first group to split expenses effortlessly!"
                  : "No groups match your current search or filter."
              }
            >
              {groups.length === 0 && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => setCreateOpen(true)}
                >
                  Create Your First Group
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <div className="grp-cards-grid">
            {filteredGroups.map((group) => {
              const meta = GROUP_TYPE_META[group.groupType] || GROUP_TYPE_META.Other;
              const balInfo = getBalanceLabel(group.userBalance?.balance, group.currency);
              const members = (group.members || []).filter((m) => m.isActive !== false);
              const isOwner = group.createdBy === myId || group.myRole === "Owner";
              const pendingCount = group.stats?.pendingSettlements || 0;
              const unsettledCount = group.stats?.unsettledExpenses || 0;

              return (
                <div
                  key={group.groupId}
                  className="grp-card"
                  onClick={() => navigate(`/user/groups/${group.groupId}`)}
                >
                  <div className="grp-card-body">
                    <div className="grp-card-top">
                      <span
                        className="grp-type-badge"
                        style={{ background: meta.softBg, color: meta.color }}
                      >
                        <TeamOutlined /> {meta.label}
                      </span>
                      <span
                        className="grp-currency-pill"
                        title={
                          (group.currency || "INR") === "INR" && preferredCurrency !== "INR"
                            ? `INR group displayed in ${preferredCurrency}`
                            : undefined
                        }
                      >
                        {(group.currency || "INR") === "INR"
                          ? preferredCurrency
                          : group.currency}
                      </span>
                    </div>

                    <div>
                      <h3 className="grp-card-title">{group.groupName}</h3>
                      <p className="grp-card-desc">
                        {group.description || "Shared expenses & settlements"}
                      </p>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className={`grp-balance-chip ${balInfo.tone}`}>
                        {balInfo.tone === "settled" && <CheckCircleOutlined />}
                        {balInfo.text}
                      </span>
                      {unsettledCount > 0 && (
                        <Tag color="blue" style={{ margin: 0 }}>
                          {unsettledCount} unsettled
                        </Tag>
                      )}
                      {pendingCount > 0 && (
                        <Tag color="warning" icon={<ClockCircleOutlined />} style={{ margin: 0 }}>
                          {pendingCount} pending
                        </Tag>
                      )}
                    </div>

                    <div className="grp-card-meta-row">
                      <div className="grp-avatar-stack" title={members.map((m) => m.name).join(", ")}>
                        {members.slice(0, 4).map((m) => (
                          <span
                            key={m.expenseAppUserId}
                            className="grp-avatar-dot"
                            style={{ background: getAvatarColor(m.expenseAppUserId || m.email) }}
                          >
                            {getInitials(m.name)}
                          </span>
                        ))}
                        {members.length > 4 && (
                          <span className="grp-avatar-dot more">+{members.length - 4}</span>
                        )}
                      </div>

                      <div className="grp-spend-stat">
                        <span>Total Spend</span>
                        <strong>
                          {formatMoney(group.stats?.totalExpenses || 0, group.currency)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div
                    className="grp-card-footer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0, fontWeight: 600 }}
                      onClick={() => navigate(`/user/groups/${group.groupId}`)}
                    >
                      Open Group <ArrowRightOutlined />
                    </Button>

                    <div className="grp-card-actions">
                      <Tooltip title="Quick Settle Up">
                        <Button
                          size="small"
                          icon={<SwapOutlined />}
                          onClick={() => setSettleTarget(group)}
                        >
                          Settle
                        </Button>
                      </Tooltip>
                      {isOwner && (
                        <Popconfirm
                          title={`Delete "${group.groupName}"?`}
                          description="This permanently deletes all group expenses and settlements."
                          okText="Delete"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => handleDeleteGroup(group.groupId, group.groupName)}
                        >
                          <Tooltip title="Delete group">
                            <Button size="small" danger icon={<DeleteOutlined />} />
                          </Tooltip>
                        </Popconfirm>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(newGroup) => {
          fetchGroups();
          if (newGroup?.groupId) {
            navigate(`/user/groups/${newGroup.groupId}`);
          }
        }}
      />

      <SettleUpModal
        open={Boolean(settleTarget)}
        group={settleTarget}
        onClose={() => setSettleTarget(null)}
        onSaved={fetchGroups}
      />
    </Layout>
  );
};

export default GroupsDirectory;
