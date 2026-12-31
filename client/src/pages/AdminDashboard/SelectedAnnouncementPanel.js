import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Card,
  Button,
  Input,
  Checkbox,
  Table,
  Tag,
  Modal,
  Alert,
  Empty,
  message,
} from "antd";
import {
  SendOutlined,
  ReloadOutlined,
  MailOutlined,
  EyeOutlined,
  UserAddOutlined,
  ClearOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from "@ant-design/icons";
import axios from "axios";
import moment from "moment";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import "./AnnouncementsPanel.css";

const MAX_SELECTED_EMAILS = 50;
const DEFAULT_SUBJECT =
  "Big Update in ExpensePro: PWA, Push Alerts, Multi-Currency, UPI QR & More";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

const parseEmailsInput = (rawText) => {
  const tokens = String(rawText || "").split(/[,;\r\n]+/);
  const seen = new Set();
  const validEmails = [];
  const invalidEmails = [];
  let duplicateCount = 0;

  for (const token of tokens) {
    const cleaned = token.trim().toLowerCase();
    if (!cleaned) continue;
    if (!EMAIL_REGEX.test(cleaned)) {
      if (!invalidEmails.includes(cleaned)) invalidEmails.push(cleaned);
      continue;
    }
    if (seen.has(cleaned)) {
      duplicateCount++;
      continue;
    }
    seen.add(cleaned);
    validEmails.push(cleaned);
  }

  return { validEmails, invalidEmails, duplicateCount };
};

const SelectedAnnouncementPanel = ({
  getAdminSession,
  onUnauthorized,
  currentAdminEmail,
}) => {
  const [emailsText, setEmailsText] = useState("");
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [customIntro, setCustomIntro] = useState("");
  const [isTestPreview, setIsTestPreview] = useState(false);
  const [countsTowardCooldown, setCountsTowardCooldown] = useState(false);

  const [quota, setQuota] = useState({
    dailyLimit: 50,
    sentToday: 0,
    remainingToday: 50,
    todayIST: "",
  });
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastResults, setLastResults] = useState(null);

  const [logsModalBatch, setLogsModalBatch] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const parsed = useMemo(() => parseEmailsInput(emailsText), [emailsText]);

  const fetchHistory = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    try {
      setHistoryLoading(true);
      const { data } = await axios.get(
        `${BASE_URL}/api/v1/admin/announcements/stats`,
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setQuota({
          dailyLimit: data.stats?.dailyLimit || 50,
          sentToday: data.stats?.sentToday || 0,
          remainingToday: data.stats?.remainingToday ?? 50,
          todayIST: data.stats?.todayIST || "",
        });
        setHistory(
          (data.batches || []).filter((b) => b.sendType === "SELECTED")
        );
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else {
        message.error(
          getResponseError(error) || "Failed to load selected send history."
        );
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [getAdminSession, onUnauthorized]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleUseMyEmail = () => {
    if (!currentAdminEmail) {
      message.warning("Your Super Admin email could not be detected.");
      return;
    }
    const lower = currentAdminEmail.trim().toLowerCase();
    if (parsed.validEmails.includes(lower)) {
      message.info("Your email is already in the list.");
      return;
    }
    setEmailsText((prev) => (prev.trim() ? `${prev.trim()}, ${lower}` : lower));
  };

  const overCap = parsed.validEmails.length > MAX_SELECTED_EMAILS;
  const overQuota =
    countsTowardCooldown && parsed.validEmails.length > quota.remainingToday;
  const canSend =
    parsed.validEmails.length > 0 && !overCap && !overQuota && !sending;

  const handleConfirmSend = async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    try {
      setSending(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/announcements/send-selected`,
        {
          emails: emailsText,
          subject: subject.trim(),
          customIntro: customIntro.trim(),
          isTestPreview,
          countsTowardCooldown,
        },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        setLastResults({
          batch: data.batch,
          results: data.results || [],
          invalidEmails: data.invalidEmails || [],
          duplicateCount: data.duplicateCount || 0,
        });
        setConfirmOpen(false);
        fetchHistory();
      }
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else {
        message.error(
          getResponseError(error) ||
            "Failed to send selected email announcements."
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleViewLogs = async (batch) => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    setLogsModalBatch(batch);
    setLogs([]);
    try {
      setLogsLoading(true);
      const { data } = await axios.get(
        `${BASE_URL}/api/v1/admin/announcements/logs`,
        {
          params: { batchId: batch.batchId, limit: 100 },
          headers: { Authorization: `Bearer ${admin.token}` },
        }
      );
      if (data.status === "success") setLogs(data.logs || []);
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized();
      else {
        message.error(getResponseError(error) || "Failed to fetch logs.");
      }
    } finally {
      setLogsLoading(false);
    }
  };

  const resultColumns = [
    {
      title: "Email",
      key: "email",
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.userName || "User"}</strong>
          <span>{r.email}</span>
        </div>
      ),
    },
    {
      title: "Account",
      dataIndex: "authProvider",
      key: "authProvider",
      width: 110,
      render: (p) => {
        const color =
          p === "GOOGLE" ? "blue" : p === "EMAIL" ? "purple" : "default";
        return <Tag color={color}>{p || "MANUAL"}</Tag>;
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (s) => (
        <Tag
          color={s === "SENT" ? "success" : "error"}
          icon={s === "SENT" ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
        >
          {s}
        </Tag>
      ),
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
            Delivered to Brevo
          </span>
        ),
    },
  ];

  const historyColumns = [
    {
      title: "Date (IST)",
      key: "date",
      width: 150,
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
      title: "Mode",
      key: "mode",
      width: 170,
      render: (_, r) => (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Tag color={r.isTestPreview ? "gold" : "blue"}>
            {r.isTestPreview ? "Preview" : "Live Template"}
          </Tag>
          {!r.countsTowardCooldown && <Tag>No Cooldown</Tag>}
        </div>
      ),
    },
    {
      title: "Results",
      key: "results",
      width: 165,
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
      width: 95,
      render: (_, r) => (
        <Button
          size="small"
          icon={<EyeOutlined />}
          onClick={() => handleViewLogs(r)}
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
      title: "Account",
      dataIndex: "authProvider",
      key: "authProvider",
      width: 100,
      render: (p) => (
        <Tag
          color={p === "GOOGLE" ? "blue" : p === "EMAIL" ? "purple" : "default"}
        >
          {p || "MANUAL"}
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

  return (
    <div className="ann-panel">
      {/* Header & Composer */}
      <Card className="users-table-card">
        <div className="ann-quota-top">
          <div>
            <h2 className="table-title" style={{ margin: 0 }}>
              Send Selected Email Announcement
            </h2>
            <p className="ann-subtitle">
              Test or send the ExpensePro product update email to specific
              comma-separated addresses (up to{" "}
              <strong>{MAX_SELECTED_EMAILS}</strong> per request). Includes the
              signed 1-click unsubscribe link and{" "}
              <code>List-Unsubscribe</code> headers so you can verify the entire
              end-to-end flow.
            </p>
          </div>
          <Button
            icon={<ReloadOutlined />}
            onClick={fetchHistory}
            loading={historyLoading}
          >
            Refresh
          </Button>
        </div>

        <div className="ann-form-grid">
          <div className="ann-field full">
            <div className="ann-label-row">
              <label htmlFor="sel-ann-emails">
                Recipient Email Addresses (comma, semicolon, or newline separated)
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Button
                  size="small"
                  icon={<UserAddOutlined />}
                  onClick={handleUseMyEmail}
                >
                  Use My Email
                </Button>
                <Button
                  size="small"
                  icon={<ClearOutlined />}
                  disabled={!emailsText}
                  onClick={() => {
                    setEmailsText("");
                    setLastResults(null);
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>

            <Input.TextArea
              id="sel-ann-emails"
              rows={3}
              value={emailsText}
              onChange={(e) => setEmailsText(e.target.value)}
              placeholder="alice@example.com, bob@gmail.com, test@company.com"
            />

            {(parsed.validEmails.length > 0 ||
              parsed.invalidEmails.length > 0 ||
              parsed.duplicateCount > 0) && (
              <>
                <div className="ann-parsed-summary">
                  <Tag color={overCap ? "error" : "success"}>
                    {parsed.validEmails.length} Valid Unique
                    {overCap ? ` (Max ${MAX_SELECTED_EMAILS})` : ""}
                  </Tag>
                  {parsed.duplicateCount > 0 && (
                    <Tag>{parsed.duplicateCount} Duplicate(s) Ignored</Tag>
                  )}
                  {parsed.invalidEmails.length > 0 && (
                    <Tag color="error">
                      {parsed.invalidEmails.length} Invalid (will be skipped)
                    </Tag>
                  )}
                </div>

                {parsed.validEmails.length > 0 && (
                  <div className="ann-chip-list">
                    {parsed.validEmails.slice(0, 15).map((email) => (
                      <Tag key={email} color="blue" style={{ margin: 0 }}>
                        {email}
                      </Tag>
                    ))}
                    {parsed.validEmails.length > 15 && (
                      <Tag style={{ margin: 0 }}>
                        +{parsed.validEmails.length - 15} more
                      </Tag>
                    )}
                  </div>
                )}

                {parsed.invalidEmails.length > 0 && (
                  <div className="ann-chip-list invalid">
                    {parsed.invalidEmails.map((bad) => (
                      <Tag key={bad} color="error" style={{ margin: 0 }}>
                        Invalid: {bad}
                      </Tag>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="ann-field full">
            <label htmlFor="sel-ann-subject">Email Subject</label>
            <Input
              id="sel-ann-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={160}
              showCount
              size="large"
              placeholder={DEFAULT_SUBJECT}
            />
          </div>

          <div className="ann-field full">
            <label htmlFor="sel-ann-intro">
              Custom Intro Message (Optional — leave blank to use the default
              polished message)
            </label>
            <Input.TextArea
              id="sel-ann-intro"
              rows={3}
              value={customIntro}
              onChange={(e) => setCustomIntro(e.target.value)}
              maxLength={1000}
              showCount
              placeholder="We've upgraded ExpensePro with a fresh modern UI, savings goals, bill reminders, group expense splitting, and stronger security..."
            />
          </div>

          <div className="ann-field full">
            <div className="ann-options-grid">
              <div className="ann-option-card">
                <Checkbox
                  checked={isTestPreview}
                  onChange={(e) => setIsTestPreview(e.target.checked)}
                >
                  Include [TEST] preview banner
                </Checkbox>
                <span className="ann-option-desc">
                  Prefixes subject with [TEST] and displays the amber preview
                  ribbon at the top of the email.
                </span>
              </div>
              <div className="ann-option-card">
                <Checkbox
                  checked={countsTowardCooldown}
                  onChange={(e) => setCountsTowardCooldown(e.target.checked)}
                >
                  Count toward 60-day cooldown &amp; daily {quota.dailyLimit} quota
                </Checkbox>
                <span className="ann-option-desc">
                  Leave unchecked when testing so your addresses stay eligible
                  for real batches ({quota.remainingToday} remaining today).
                </span>
              </div>
            </div>
          </div>
        </div>

        {overCap && (
          <Alert
            type="error"
            showIcon
            style={{ marginTop: 14 }}
            message={`Too many emails (${parsed.validEmails.length}). Please limit to ${MAX_SELECTED_EMAILS} addresses per send.`}
          />
        )}

        {overQuota && (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 14 }}
            message={`Daily batch quota remaining today is ${quota.remainingToday}/${quota.dailyLimit}. Uncheck "Count toward 60-day cooldown & daily quota" for testing or send fewer emails.`}
          />
        )}

        <div className="ann-actions">
          <Button
            type="primary"
            icon={<SendOutlined />}
            size="large"
            disabled={!canSend}
            loading={sending}
            onClick={() => setConfirmOpen(true)}
          >
            {parsed.validEmails.length > 0
              ? `Send to ${parsed.validEmails.length} Selected Email${
                  parsed.validEmails.length === 1 ? "" : "s"
                }`
              : "Send to Selected Emails"}
          </Button>
        </div>
      </Card>

      {/* Instant Results Card */}
      {lastResults && (
        <Card className="users-table-card">
          <h3 className="ann-section-heading">
            <MailOutlined /> Latest Selected Send Results (
            {lastResults.batch?.sentCount || 0} Sent
            {lastResults.batch?.failedCount > 0
              ? ` • ${lastResults.batch.failedCount} Failed`
              : ""}
            )
          </h3>
          {lastResults.invalidEmails?.length > 0 && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 14 }}
              message={`Skipped ${lastResults.invalidEmails.length} invalid email(s): ${lastResults.invalidEmails.join(", ")}`}
            />
          )}
          <Table
            columns={resultColumns}
            dataSource={lastResults.results}
            rowKey="email"
            pagination={{ pageSize: 10 }}
            scroll={{ x: 640 }}
            className="admin-users-table"
          />
        </Card>
      )}

      {/* Selected Send History */}
      <Card className="users-table-card">
        <h3 className="ann-section-heading">
          Selected Send History ({history.length})
        </h3>
        <Table
          columns={historyColumns}
          dataSource={history}
          rowKey="batchId"
          loading={historyLoading}
          scroll={{ x: 740 }}
          pagination={{ pageSize: 8 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No selected email announcements sent yet."
              />
            ),
          }}
          className="admin-users-table"
        />
      </Card>

      {/* Confirmation Modal */}
      <Modal
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <ExclamationCircleOutlined
              style={{ color: "var(--warning-color)" }}
            />
            Confirm Selected Email Send
          </span>
        }
        open={confirmOpen}
        onCancel={() => !sending && setConfirmOpen(false)}
        footer={[
          <Button
            key="cancel"
            disabled={sending}
            onClick={() => setConfirmOpen(false)}
          >
            Cancel
          </Button>,
          <Button
            key="send"
            type="primary"
            icon={<SendOutlined />}
            loading={sending}
            onClick={handleConfirmSend}
          >
            Yes, Send Now ({parsed.validEmails.length})
          </Button>,
        ]}
        width={520}
      >
        <p style={{ margin: "0 0 10px", color: "var(--text-primary)" }}>
          Send the announcement email to{" "}
          <strong>{parsed.validEmails.length}</strong> recipient
          {parsed.validEmails.length === 1 ? "" : "s"}?
        </p>
        <p
          style={{
            margin: "0 0 10px",
            color: "var(--text-secondary)",
            fontSize: "0.86rem",
          }}
        >
          <strong>Subject:</strong>{" "}
          {isTestPreview && !subject.trim().startsWith("[TEST]")
            ? `[TEST] ${subject.trim()}`
            : subject.trim()}
        </p>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
          <Tag color={isTestPreview ? "gold" : "blue"}>
            {isTestPreview ? "Preview Banner ON" : "Exact Live Template"}
          </Tag>
          <Tag color={countsTowardCooldown ? "warning" : "default"}>
            {countsTowardCooldown
              ? "Counts toward Quota & 60-day Cooldown"
              : "Test Mode (No Cooldown / Quota)"}
          </Tag>
        </div>
        <div className="ann-chip-list" style={{ maxHeight: 120, overflowY: "auto" }}>
          {parsed.validEmails.map((e) => (
            <Tag key={e} style={{ margin: 0 }}>
              {e}
            </Tag>
          ))}
        </div>
      </Modal>

      {/* Delivery Log Modal */}
      <Modal
        title={`Selected Delivery Log — ${logsModalBatch?.sentDateIST || ""} (${
          logsModalBatch?.batchId || ""
        })`}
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
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No delivery records found."
              />
            ),
          }}
        />
      </Modal>
    </div>
  );
};

export default SelectedAnnouncementPanel;
