import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Card,
  Button,
  Input,
  InputNumber,
  Progress,
  Table,
  Tag,
  Modal,
  Alert,
  Spin,
  Empty,
  message,
} from "antd";
import {
  SendOutlined,
  ReloadOutlined,
  MailOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  StopOutlined,
  UserDeleteOutlined,
  EyeOutlined,
  ExperimentOutlined,
  ExclamationCircleOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import axios from "axios";
import moment from "moment";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import "./AnnouncementsPanel.css";

const AnnouncementsPanel = ({ getAdminSession, onUnauthorized }) => {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    dailyLimit: 50,
    cooldownDays: 60,
    todayIST: "",
    sentToday: 0,
    remainingToday: 50,
    totalUniqueVerified: 0,
    guestSubscribersCount: 0,
    convertedSubscribersCount: 0,
    unsubscribedGuestsCount: 0,
    eligibleCount: 0,
    onCooldownCount: 0,
    unsubscribedCount: 0,
    pendingDeletionCount: 0,
  });
  const [batches, setBatches] = useState([]);
  const [subject, setSubject] = useState(
    "Big Update in ExpensePro: PWA, Push Alerts, Multi-Currency, UPI QR & More"
  );
  const [customIntro, setCustomIntro] = useState("");
  const [batchSize, setBatchSize] = useState(50);

  const [sendingTest, setSendingTest] = useState(false);
  const [sendingBatch, setSendingBatch] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const [logsModalBatch, setLogsModalBatch] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const [unsubscribedUsers, setUnsubscribedUsers] = useState([]);
  const [unsubLoading, setUnsubLoading] = useState(false);
  const [unsubSearch, setUnsubSearch] = useState("");
  const unsubCardRef = useRef(null);

  const [guestSubscribers, setGuestSubscribers] = useState([]);
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestSearch, setGuestSearch] = useState("");
  const [guestMeta, setGuestMeta] = useState({ convertedCount: 0, totalActiveSubscribers: 0 });
  const guestCardRef = useRef(null);

  const fetchGuestSubscribers = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    try {
      setGuestLoading(true);
      const { data } = await axios.get(
        `${BASE_URL}/api/v1/admin/announcements/guest-subscribers`,
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setGuestSubscribers(data.subscribers || []);
        setGuestMeta({
          convertedCount: data.convertedCount || 0,
          totalActiveSubscribers: data.totalActiveSubscribers || 0,
        });
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else {
        message.error(
          getResponseError(error) || "Failed to load guest subscribers."
        );
      }
    } finally {
      setGuestLoading(false);
    }
  }, [getAdminSession, onUnauthorized]);

  const fetchUnsubscribedUsers = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    try {
      setUnsubLoading(true);
      const { data } = await axios.get(
        `${BASE_URL}/api/v1/admin/announcements/unsubscribed`,
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setUnsubscribedUsers(data.users || []);
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else {
        message.error(
          getResponseError(error) || "Failed to load unsubscribed users."
        );
      }
    } finally {
      setUnsubLoading(false);
    }
  }, [getAdminSession, onUnauthorized]);

  const fetchStats = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    try {
      setLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/announcements/stats`, {
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      if (data.status === "success") {
        const s = data.stats;
        setStats(s);
        setBatches(
          (data.batches || []).filter((b) => (b.sendType || "BATCH") === "BATCH")
        );
        const maxSendable = Math.max(
          1,
          Math.min(s.dailyLimit || 50, s.remainingToday || 0, s.eligibleCount || 0)
        );
        setBatchSize((prev) => {
          if (s.remainingToday === 0 || s.eligibleCount === 0) return 0;
          if (!prev || prev < 1 || prev > maxSendable) return maxSendable;
          return prev;
        });
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else message.error(getResponseError(error) || "Failed to load announcement stats.");
    } finally {
      setLoading(false);
    }
  }, [getAdminSession, onUnauthorized]);

  useEffect(() => {
    fetchStats();
    fetchUnsubscribedUsers();
    fetchGuestSubscribers();
  }, [fetchStats, fetchUnsubscribedUsers, fetchGuestSubscribers]);

  const handleRefreshAll = () => {
    fetchStats();
    fetchUnsubscribedUsers();
    fetchGuestSubscribers();
  };

  const scrollToGuestSubscribers = () => {
    if (guestCardRef.current) {
      guestCardRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const filteredGuestSubscribers = useMemo(() => {
    const q = guestSearch.trim().toLowerCase();
    if (!q) return guestSubscribers;
    return guestSubscribers.filter((g) =>
      [g.email, g.source].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [guestSubscribers, guestSearch]);

  const scrollToUnsubscribed = () => {
    if (unsubCardRef.current) {
      unsubCardRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const filteredUnsubscribed = useMemo(() => {
    const q = unsubSearch.trim().toLowerCase();
    if (!q) return unsubscribedUsers;
    return unsubscribedUsers.filter((u) =>
      [u.userName, u.email, u.expenseAppUserId, ...(u.authProviders || [])].some((v) =>
        String(v || "").toLowerCase().includes(q)
      )
    );
  }, [unsubscribedUsers, unsubSearch]);

  const maxAllowedNow = Math.min(
    stats.dailyLimit || 50,
    stats.remainingToday || 0,
    stats.eligibleCount || 0
  );
  const effectiveBatchSize = Math.min(Math.max(Number(batchSize) || 0, 0), maxAllowedNow);
  const quotaPct = Math.round(((stats.sentToday || 0) / (stats.dailyLimit || 50)) * 100);

  const handleSendTest = async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    try {
      setSendingTest(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/announcements/preview-test`,
        {
          subject: subject.trim(),
          customIntro: customIntro.trim(),
        },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else message.error(getResponseError(error) || "Failed to send test preview email.");
    } finally {
      setSendingTest(false);
    }
  };

  const handleConfirmSendBatch = async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    try {
      setSendingBatch(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/announcements/send-batch`,
        {
          subject: subject.trim(),
          customIntro: customIntro.trim(),
          batchSize: effectiveBatchSize,
        },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        setConfirmModalOpen(false);
        fetchStats();
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else message.error(getResponseError(error) || "Failed to send announcement batch.");
    } finally {
      setSendingBatch(false);
    }
  };

  const handleViewBatchLogs = async (batch) => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    setLogsModalBatch(batch);
    setLogs([]);
    try {
      setLogsLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/announcements/logs`, {
        params: { batchId: batch.batchId, limit: 100 },
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      if (data.status === "success") {
        setLogs(data.logs || []);
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else message.error(getResponseError(error) || "Failed to fetch delivery logs.");
    } finally {
      setLogsLoading(false);
    }
  };

  const batchColumns = [
    {
      title: "Date (IST)",
      key: "date",
      width: 155,
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.sentDateIST}</strong>
          <span>{r.createdAt ? moment(r.createdAt).format("HH:mm") : ""}</span>
        </div>
      ),
    },
    {
      title: "Subject",
      dataIndex: "subject",
      key: "subject",
    },
    {
      title: "Sent By",
      key: "sentBy",
      width: 165,
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.sentBy?.name || "Super Admin"}</strong>
          <span>{r.sentBy?.email || ""}</span>
        </div>
      ),
    },
    {
      title: "Results",
      key: "results",
      width: 180,
      render: (_, r) => (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Tag color="success">{r.sentCount || 0} Sent</Tag>
          {r.failedCount > 0 && <Tag color="error">{r.failedCount} Failed</Tag>}
        </div>
      ),
    },
    {
      title: "Log",
      key: "log",
      width: 100,
      render: (_, r) => (
        <Button
          size="small"
          icon={<EyeOutlined />}
          onClick={() => handleViewBatchLogs(r)}
        >
          View
        </Button>
      ),
    },
  ];

  const logColumns = [
    {
      title: "Recipient",
      key: "recipient",
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.userName || "User"}</strong>
          <span>{r.email}</span>
        </div>
      ),
    },
    {
      title: "Provider",
      dataIndex: "authProvider",
      key: "authProvider",
      width: 110,
      render: (p) => (
        <Tag
          color={
            p === "GOOGLE"
              ? "blue"
              : p === "SUBSCRIBER"
                ? "cyan"
                : "default"
          }
        >
          {p}
        </Tag>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 95,
      render: (s) => <Tag color={s === "SENT" ? "success" : "error"}>{s}</Tag>,
    },
    {
      title: "Details",
      key: "details",
      render: (_, r) =>
        r.status === "FAILED" ? (
          <span style={{ color: "var(--danger-color)", fontSize: 12 }}>
            {r.errorMessage || "Send failed"}
          </span>
        ) : (
          <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>
            {r.sentAt ? moment(r.sentAt).format("DD MMM YYYY, HH:mm") : ""}
          </span>
        ),
    },
  ];

  const unsubscribedColumns = [
    {
      title: "User",
      key: "user",
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.userName || "User"}</strong>
          <span>{r.email}</span>
        </div>
      ),
    },
    {
      title: "User ID",
      dataIndex: "expenseAppUserId",
      key: "expenseAppUserId",
      width: 165,
      render: (id) =>
        id ? <Tag color="blue">{id}</Tag> : <span style={{ color: "var(--text-secondary)" }}>—</span>,
    },
    {
      title: "Account",
      key: "authProviders",
      width: 160,
      render: (_, r) => (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(r.authProviders || ["EMAIL"]).map((p) => (
            <Tag
              key={p}
              color={
                p === "GOOGLE"
                  ? "orange"
                  : p === "SUBSCRIBER"
                    ? "cyan"
                    : "purple"
              }
              style={{ margin: 0 }}
            >
              {p}
            </Tag>
          ))}
        </div>
      ),
    },
    {
      title: "Verified",
      dataIndex: "isVerified",
      key: "isVerified",
      width: 115,
      render: (v) => (
        <Tag color={v ? "success" : "default"}>{v ? "Verified" : "Unverified"}</Tag>
      ),
    },
    {
      title: "Unsubscribed On",
      dataIndex: "unsubscribedAt",
      key: "unsubscribedAt",
      width: 180,
      render: (t) =>
        t ? (
          <div className="admin-user-cell">
            <strong>{moment(t).format("DD MMM YYYY")}</strong>
            <span>{moment(t).format("HH:mm")}</span>
          </div>
        ) : (
          <span style={{ color: "var(--text-secondary)", fontStyle: "italic" }}>
            Not recorded
          </span>
        ),
    },
  ];

  if (loading && !stats.todayIST) {
    return (
      <Card className="users-table-card">
        <div style={{ textAlign: "center", padding: "60px 0" }}>
          <Spin size="large" tip="Loading announcement quota & eligibility..." />
        </div>
      </Card>
    );
  }

  return (
    <div className="ann-panel">
      {/* Daily Quota Banner */}
      <Card className="users-table-card ann-quota-card">
        <div className="ann-quota-top">
          <div>
            <h2 className="table-title" style={{ margin: 0 }}>
              Product Update Announcements
            </h2>
            <p className="ann-subtitle">
              Safely notify verified Email &amp; Google users in batches of up to{" "}
              <strong>{stats.dailyLimit}/day</strong> (reserves Brevo quota for OTPs &amp; resets),
              deduplicated across collections with a strict{" "}
              <strong>{stats.cooldownDays}-day cooldown</strong> per email.
            </p>
          </div>
          <Button icon={<ReloadOutlined />} onClick={handleRefreshAll} loading={loading || unsubLoading}>
            Refresh
          </Button>
        </div>

        <div className="ann-progress-wrap">
          <div className="ann-progress-labels">
            <span>
              Daily Quota ({stats.todayIST || "Today"} IST):{" "}
              <strong>
                {stats.sentToday} / {stats.dailyLimit}
              </strong>{" "}
              emails sent
            </span>
            <span className="ann-remaining">
              {stats.remainingToday} remaining today
            </span>
          </div>
          <Progress
            percent={Math.min(quotaPct, 100)}
            strokeColor={stats.remainingToday === 0 ? "#dc2626" : "#2563eb"}
            trailColor="var(--bg-elevated)"
            showInfo={false}
          />
        </div>

        <div className="ann-kpi-grid">
          <div className="ann-kpi-box success">
            <span className="ann-kpi-label">
              <CheckCircleOutlined /> Eligible Right Now
            </span>
            <strong className="ann-kpi-value">{stats.eligibleCount}</strong>
            <span className="ann-kpi-sub">
              {stats.totalUniqueVerified} registered + {stats.guestSubscribersCount || 0} guest
            </span>
          </div>
          <div
            className="ann-kpi-box clickable"
            role="button"
            tabIndex={0}
            onClick={scrollToGuestSubscribers}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                scrollToGuestSubscribers();
              }
            }}
            title="Click to jump to Guest Subscribers list"
          >
            <span className="ann-kpi-label">
              <MailOutlined /> Guest Subscribers
            </span>
            <strong className="ann-kpi-value">{stats.guestSubscribersCount || 0}</strong>
            <span className="ann-kpi-sub ann-kpi-link">
              Not signed up yet &darr;
            </span>
          </div>
          <div className="ann-kpi-box warning">
            <span className="ann-kpi-label">
              <ClockCircleOutlined /> On {stats.cooldownDays}-Day Cooldown
            </span>
            <strong className="ann-kpi-value">{stats.onCooldownCount}</strong>
            <span className="ann-kpi-sub">Already notified recently</span>
          </div>
          <div
            className="ann-kpi-box clickable"
            role="button"
            tabIndex={0}
            onClick={scrollToUnsubscribed}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                scrollToUnsubscribed();
              }
            }}
            title="Click to jump to Unsubscribed Users list"
          >
            <span className="ann-kpi-label">
              <StopOutlined /> Unsubscribed
            </span>
            <strong className="ann-kpi-value">{stats.unsubscribedCount}</strong>
            <span className="ann-kpi-sub ann-kpi-link">
              View opted-out list &darr;
            </span>
          </div>
          <div className="ann-kpi-box">
            <span className="ann-kpi-label">
              <UserDeleteOutlined /> Pending Deletion
            </span>
            <strong className="ann-kpi-value">{stats.pendingDeletionCount}</strong>
            <span className="ann-kpi-sub">Automatically excluded</span>
          </div>
        </div>
      </Card>

      {/* Composer Card */}
      <Card className="users-table-card">
        <h3 className="ann-section-heading">
          <MailOutlined /> Compose &amp; Send Batch
        </h3>

        <div className="ann-form-grid">
          <div className="ann-field full">
            <label htmlFor="ann-subject">Email Subject</label>
            <Input
              id="ann-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={160}
              showCount
              placeholder="Big Update in ExpensePro: PWA, Push Alerts, Multi-Currency, UPI QR & More"
              size="large"
            />
          </div>

          <div className="ann-field full">
            <label htmlFor="ann-intro">
              Custom Intro Message (Optional — leave blank to use the polished default message)
            </label>
            <Input.TextArea
              id="ann-intro"
              rows={3}
              value={customIntro}
              onChange={(e) => setCustomIntro(e.target.value)}
              maxLength={1000}
              showCount
              placeholder="We've shipped ExpensePro's biggest upgrade yet — installable PWA, free Web Push alerts, live Multi-Currency conversion, Recurring rules, Smart Audit, and 1-tap UPI QR settlements..."
            />
          </div>

          <div className="ann-field">
            <label htmlFor="ann-batch-size">
              Batch Size (Max available now: {maxAllowedNow})
            </label>
            <InputNumber
              id="ann-batch-size"
              min={maxAllowedNow > 0 ? 1 : 0}
              max={Math.max(maxAllowedNow, 0)}
              value={effectiveBatchSize}
              onChange={(val) => setBatchSize(val || 0)}
              disabled={maxAllowedNow === 0}
              size="large"
              style={{ width: "100%" }}
            />
          </div>

          <div className="ann-field ann-info-note">
            <Alert
              type="info"
              showIcon
              message="1-Click Unsubscribe & Test Preview Included"
              description="Every real batch email includes List-Unsubscribe headers and a signed 1-click unsubscribe link. Use Send Test Email to Me first to inspect the formatting in your inbox."
            />
          </div>
        </div>

        <div className="ann-actions">
          <Button
            icon={<ExperimentOutlined />}
            size="large"
            loading={sendingTest}
            disabled={sendingBatch}
            onClick={handleSendTest}
          >
            Send Test Email to Me
          </Button>
          <Button
            type="primary"
            icon={<SendOutlined />}
            size="large"
            disabled={maxAllowedNow === 0 || effectiveBatchSize < 1 || sendingTest}
            onClick={() => setConfirmModalOpen(true)}
          >
            {maxAllowedNow === 0
              ? stats.remainingToday === 0
                ? "Daily Limit Reached (50/50)"
                : "No Eligible Users"
              : `Send Batch (${effectiveBatchSize} Email${effectiveBatchSize === 1 ? "" : "s"})`}
          </Button>
        </div>
      </Card>

      {/* Batch History */}
      <Card className="users-table-card">
        <h3 className="ann-section-heading">Batch Send History ({batches.length})</h3>
        <Table
          columns={batchColumns}
          dataSource={batches}
          rowKey="batchId"
          scroll={{ x: 740 }}
          pagination={{ pageSize: 8 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No announcement batches sent yet."
              />
            ),
          }}
          className="admin-users-table"
        />
      </Card>

      {/* Guest Subscribers (Subscribed Only — Not Registered) */}
      <div ref={guestCardRef}>
        <Card className="users-table-card">
          <div className="admin-table-toolbar">
            <div>
              <h3 className="ann-section-heading" style={{ margin: 0 }}>
                <MailOutlined style={{ color: "#0d9488" }} /> Guest Subscribers — Not Registered (
                {filteredGuestSubscribers.length}
                {guestSearch.trim() ? ` of ${guestSubscribers.length}` : ""})
              </h3>
              <p className="ann-subtitle" style={{ marginTop: 4 }}>
                Visitors who subscribed from the public landing page and have{" "}
                <strong>not signed up</strong> for an ExpensePro account yet. They are
                automatically included in announcement batches (respecting the 50/day cap &amp;{" "}
                {stats.cooldownDays}-day cooldown).
                {guestMeta.convertedCount > 0 && (
                  <>
                    {" "}
                    <strong>{guestMeta.convertedCount}</strong> earlier subscriber
                    {guestMeta.convertedCount === 1 ? " has" : "s have"} since registered!
                  </>
                )}
              </p>
            </div>
            <div className="admin-toolbar-right">
              <Input
                placeholder="Search subscriber email..."
                allowClear
                value={guestSearch}
                onChange={(e) => setGuestSearch(e.target.value)}
                prefix={<SearchOutlined />}
                style={{ width: 240 }}
              />
              <Button
                icon={<ReloadOutlined />}
                onClick={fetchGuestSubscribers}
                loading={guestLoading}
              >
                Refresh
              </Button>
            </div>
          </div>

          <Table
            columns={[
              {
                title: "Subscriber Email",
                dataIndex: "email",
                key: "email",
                render: (email) => <strong>{email}</strong>,
              },
              {
                title: "Source",
                dataIndex: "source",
                key: "source",
                width: 145,
                render: (src) => <Tag color="cyan">{src === "FOOTER" ? "Footer" : "Landing Page"}</Tag>,
              },
              {
                title: "Subscribed On",
                dataIndex: "subscribedAt",
                key: "subscribedAt",
                width: 165,
                render: (dt) =>
                  dt ? moment(dt).format("DD MMM YYYY, HH:mm") : "—",
              },
              {
                title: "Next Batch",
                key: "eligibleForNextBatch",
                width: 135,
                render: (_, r) =>
                  r.eligibleForNextBatch ? (
                    <Tag color="success">Eligible</Tag>
                  ) : (
                    <Tag color="warning">On Cooldown</Tag>
                  ),
              },
            ]}
            dataSource={filteredGuestSubscribers}
            rowKey="_id"
            loading={guestLoading}
            scroll={{ x: 640 }}
            pagination={{ pageSize: 8, showTotal: (t) => `${t} guest subscriber(s)` }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    guestSearch.trim()
                      ? "No guest subscribers match your search."
                      : "No non-registered guest subscribers yet."
                  }
                />
              ),
            }}
            className="admin-users-table"
          />
        </Card>
      </div>

      {/* Unsubscribed Users List */}
      <div ref={unsubCardRef}>
        <Card className="users-table-card">
          <div className="admin-table-toolbar">
            <div>
              <h3 className="ann-section-heading" style={{ margin: 0 }}>
                <StopOutlined style={{ color: "var(--danger-color)" }} /> Unsubscribed Users (
                {filteredUnsubscribed.length}
                {unsubSearch.trim() ? ` of ${unsubscribedUsers.length}` : ""})
              </h3>
              <p className="ann-subtitle" style={{ marginTop: 4 }}>
                Users who opted out of product update emails via the 1-click unsubscribe link or
                their profile settings. They are automatically excluded from all future batches and
                can re-enable updates anytime from My Profile &rarr; Security &amp; Password.
              </p>
            </div>
            <div className="admin-toolbar-right">
              <Input
                placeholder="Search name, email, or user ID..."
                allowClear
                value={unsubSearch}
                onChange={(e) => setUnsubSearch(e.target.value)}
                prefix={<SearchOutlined />}
                style={{ width: 250 }}
              />
              <Button
                icon={<ReloadOutlined />}
                onClick={fetchUnsubscribedUsers}
                loading={unsubLoading}
              >
                Refresh
              </Button>
            </div>
          </div>

          <Table
            columns={unsubscribedColumns}
            dataSource={filteredUnsubscribed}
            rowKey="email"
            loading={unsubLoading}
            scroll={{ x: 740 }}
            pagination={{ pageSize: 8, showTotal: (t) => `${t} unsubscribed` }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    unsubSearch.trim()
                      ? "No unsubscribed users match your search."
                      : "No users have unsubscribed from product updates."
                  }
                />
              ),
            }}
            className="admin-users-table"
          />
        </Card>
      </div>

      {/* Confirmation Modal */}
      <Modal
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <ExclamationCircleOutlined style={{ color: "var(--warning-color)" }} />
            Confirm Announcement Batch
          </span>
        }
        open={confirmModalOpen}
        onCancel={() => !sendingBatch && setConfirmModalOpen(false)}
        footer={[
          <Button
            key="cancel"
            disabled={sendingBatch}
            onClick={() => setConfirmModalOpen(false)}
          >
            Cancel
          </Button>,
          <Button
            key="send"
            type="primary"
            icon={<SendOutlined />}
            loading={sendingBatch}
            onClick={handleConfirmSendBatch}
          >
            Yes, Send {effectiveBatchSize} Email{effectiveBatchSize === 1 ? "" : "s"}
          </Button>,
        ]}
        width={500}
      >
        <p style={{ margin: "0 0 10px", color: "var(--text-primary)" }}>
          You are about to send <strong>{effectiveBatchSize}</strong> product update
          email{effectiveBatchSize === 1 ? "" : "s"} to verified users who have not
          received an update in the last <strong>{stats.cooldownDays} days</strong>.
        </p>
        <p style={{ margin: "0 0 8px", color: "var(--text-secondary)", fontSize: "0.88rem" }}>
          <strong>Subject:</strong> {subject.trim()}
        </p>
        <Alert
          type="warning"
          showIcon
          message="Sending sequentially via Brevo API"
          description="Please keep this tab open until the batch completes (50 emails typically take ~15–25 seconds). Duplicates, unsubscribed users, and pending deletions are skipped automatically."
        />
      </Modal>

      {/* Batch Delivery Log Modal */}
      <Modal
        title={`Delivery Log — ${logsModalBatch?.sentDateIST || ""} (${logsModalBatch?.batchId || ""})`}
        open={Boolean(logsModalBatch)}
        onCancel={() => setLogsModalBatch(null)}
        footer={[
          <Button key="close" onClick={() => setLogsModalBatch(null)}>
            Close
          </Button>,
        ]}
        width={760}
      >
        <Table
          columns={logColumns}
          dataSource={logs}
          rowKey="_id"
          loading={logsLoading}
          pagination={{ pageSize: 10 }}
          scroll={{ x: 560 }}
          locale={{ emptyText: <Empty description="No delivery records found." /> }}
        />
      </Modal>
    </div>
  );
};

export default AnnouncementsPanel;
