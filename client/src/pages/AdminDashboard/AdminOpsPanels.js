import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Table,
  Tag,
  Button,
  Input,
  Select,
  Switch,
  Drawer,
  Modal,
  Alert,
  Spin,
  Popconfirm,
  Empty,
  message,
  Descriptions,
  DatePicker,
  Segmented,
} from "antd";
import {
  ReloadOutlined,
  DownloadOutlined,
  FileSearchOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  CloudServerOutlined,
  DatabaseOutlined,
  SyncOutlined,
  BarChartOutlined,
  SafetyOutlined,
  LockOutlined,
  FlagOutlined,
  StopOutlined,
  UndoOutlined,
  DeleteOutlined,
  SearchOutlined,
  BulbOutlined,
  TeamOutlined,
  SafetyCertificateOutlined,
  InboxOutlined,
  UserDeleteOutlined,
  MailOutlined,
  SendOutlined,
  ProfileOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  Cell,
} from "recharts";
import moment from "moment";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import "../../components/common/CommandPalette.css";
import "./AdminOpsPanels.css";

const getAdminHeaders = () => {
  try {
    const admin = JSON.parse(localStorage.getItem("admin") || "{}");
    return admin?.token ? { Authorization: `Bearer ${admin.token}` } : {};
  } catch {
    return {};
  }
};

const formatUptime = (seconds = 0) => {
  const s = Math.max(0, Number(seconds) || 0);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
};

// ============================================================
// A1 — IMMUTABLE ADMIN AUDIT LOGS PANEL
// ============================================================
export const AuditLogsPanel = ({ isSuperAdmin }) => {
  const [logs, setLogs] = useState([]);
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0 });
  const [filters, setFilters] = useState({
    action: "ALL",
    status: "ALL",
    targetType: "ALL",
    actorEmail: "",
  });
  const [selectedLog, setSelectedLog] = useState(null);

  const fetchLogs = useCallback(
    async (page = 1, activeFilters = filters) => {
      try {
        setLoading(true);
        const params = {
          page,
          limit: 20,
          ...(activeFilters.action !== "ALL" ? { action: activeFilters.action } : {}),
          ...(activeFilters.status !== "ALL" ? { status: activeFilters.status } : {}),
          ...(activeFilters.targetType !== "ALL" ? { targetType: activeFilters.targetType } : {}),
          ...(isSuperAdmin && activeFilters.actorEmail.trim()
            ? { actorEmail: activeFilters.actorEmail.trim() }
            : {}),
        };
        const { data } = await axios.get(`${BASE_URL}/api/v1/admin/audit-logs`, {
          params,
          headers: getAdminHeaders(),
        });
        setLogs(data.logs || []);
        setActions(data.actions || []);
        setPagination(data.pagination || { page, limit: 20, total: 0 });
      } catch (err) {
        message.error(getResponseError(err, "Failed to load audit logs."));
      } finally {
        setLoading(false);
      }
    },
    [filters, isSuperAdmin]
  );

  useEffect(() => {
    fetchLogs(1, filters);
  }, [fetchLogs, filters]);

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const res = await axios.get(`${BASE_URL}/api/v1/admin/audit-logs/export`, {
        params: {
          ...(filters.action !== "ALL" ? { action: filters.action } : {}),
          ...(filters.status !== "ALL" ? { status: filters.status } : {}),
          ...(filters.targetType !== "ALL" ? { targetType: filters.targetType } : {}),
          ...(filters.actorEmail.trim() ? { actorEmail: filters.actorEmail.trim() } : {}),
        },
        headers: getAdminHeaders(),
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv;charset=utf-8;" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `expensepro-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      message.success("Audit logs exported securely (formula-injection protected).");
    } catch (err) {
      message.error(getResponseError(err, "Export failed."));
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      title: "Timestamp",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 170,
      render: (t) => (t ? moment(t).format("DD MMM YYYY, HH:mm:ss") : "—"),
    },
    {
      title: "Actor",
      key: "actor",
      width: 210,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.actorName || r.actorEmail}</div>
          <div style={{ fontSize: 12, opacity: 0.72 }}>
            {r.actorEmail}{" "}
            <Tag color={r.actorRole === "SUPER_ADMIN" ? "gold" : "blue"} style={{ marginLeft: 4 }}>
              {r.actorRole}
            </Tag>
          </div>
        </div>
      ),
    },
    {
      title: "Action",
      dataIndex: "action",
      key: "action",
      width: 215,
      render: (a) => <Tag color="geekblue">{a}</Tag>,
    },
    {
      title: "Target",
      key: "target",
      width: 200,
      render: (_, r) => (
        <div>
          <Tag>{r.targetType}</Tag>
          <div style={{ fontSize: 12, marginTop: 2 }}>{r.targetLabel || r.targetId || "—"}</div>
        </div>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 105,
      render: (s) =>
        s === "SUCCESS" ? (
          <Tag color="success" icon={<CheckCircleOutlined />}>OK</Tag>
        ) : (
          <Tag color="error" icon={<CloseCircleOutlined />}>FAIL</Tag>
        ),
    },
    {
      title: "IP",
      dataIndex: "ipAddress",
      key: "ipAddress",
      width: 120,
      render: (ip) => <span style={{ fontSize: 12 }}>{ip || "—"}</span>,
    },
  ];

  return (
    <div className="aop-wrap">
      <div className="aop-panel">
        <div className="aop-panel-head">
          <div>
            <h3 className="aop-panel-title">
              <FileSearchOutlined /> Immutable Admin Audit Logs
            </h3>
            <p className="aop-panel-sub">
              Append-only compliance trail — updates &amp; deletes are blocked at the database layer.{" "}
              {isSuperAdmin ? "Viewing all admins." : "Scoped to your own actions."}
            </p>
          </div>
          <div className="aop-actions">
            <Button icon={<ReloadOutlined />} onClick={() => fetchLogs(pagination.page, filters)} loading={loading}>
              Refresh
            </Button>
            {isSuperAdmin && (
              <Button
                type="primary"
                icon={<DownloadOutlined />}
                onClick={handleExportCsv}
                loading={exporting}
              >
                Export CSV
              </Button>
            )}
          </div>
        </div>

        <div className="aop-filters">
          <Select
            value={filters.action}
            onChange={(val) => setFilters((f) => ({ ...f, action: val }))}
            style={{ minWidth: 200 }}
          >
            <Select.Option value="ALL">All Actions</Select.Option>
            {actions.map((a) => (
              <Select.Option key={a} value={a}>{a}</Select.Option>
            ))}
          </Select>

          <Select
            value={filters.targetType}
            onChange={(val) => setFilters((f) => ({ ...f, targetType: val }))}
            style={{ minWidth: 160 }}
          >
            <Select.Option value="ALL">All Targets</Select.Option>
            <Select.Option value="admin">Admin</Select.Option>
            <Select.Option value="user">User</Select.Option>
            <Select.Option value="contact_message">Contact Message</Select.Option>
            <Select.Option value="announcement">Announcement</Select.Option>
            <Select.Option value="feature_flag">Feature Flag</Select.Option>
            <Select.Option value="session">Session</Select.Option>
            <Select.Option value="system">System</Select.Option>
            <Select.Option value="audit_log">Audit Log</Select.Option>
          </Select>

          <Select
            value={filters.status}
            onChange={(val) => setFilters((f) => ({ ...f, status: val }))}
            style={{ minWidth: 130 }}
          >
            <Select.Option value="ALL">All Status</Select.Option>
            <Select.Option value="SUCCESS">Success</Select.Option>
            <Select.Option value="FAILURE">Failure</Select.Option>
          </Select>

          {isSuperAdmin && (
            <Input
              placeholder="Filter by actor email..."
              allowClear
              value={filters.actorEmail}
              onChange={(e) => setFilters((f) => ({ ...f, actorEmail: e.target.value }))}
              style={{ maxWidth: 240 }}
              prefix={<SearchOutlined />}
            />
          )}
        </div>

        <Table
          rowKey="_id"
          columns={columns}
          dataSource={logs}
          loading={loading}
          scroll={{ x: "max-content" }}
          onRow={(record) => ({
            onClick: () => setSelectedLog(record),
            style: { cursor: "pointer" },
          })}
          pagination={{
            current: pagination.page,
            pageSize: pagination.limit,
            total: pagination.total,
            onChange: (p) => fetchLogs(p, filters),
            showTotal: (tot) => `${tot} audit event${tot === 1 ? "" : "s"}`,
          }}
          locale={{ emptyText: <Empty description="No audit log entries match your filters yet." /> }}
        />
      </div>

      <Drawer
        title="Audit Event Details"
        placement="right"
        width={480}
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
      >
        {selectedLog && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="Action"><Tag color="geekblue">{selectedLog.action}</Tag></Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={selectedLog.status === "SUCCESS" ? "success" : "error"}>
                  {selectedLog.status}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Actor">{selectedLog.actorName} ({selectedLog.actorEmail})</Descriptions.Item>
              <Descriptions.Item label="Role">{selectedLog.actorRole}</Descriptions.Item>
              <Descriptions.Item label="Target">{selectedLog.targetType}: {selectedLog.targetLabel || selectedLog.targetId}</Descriptions.Item>
              <Descriptions.Item label="Timestamp">{moment(selectedLog.createdAt).format("DD MMM YYYY, HH:mm:ss")}</Descriptions.Item>
              <Descriptions.Item label="IP Address">{selectedLog.ipAddress || "—"}</Descriptions.Item>
              <Descriptions.Item label="User Agent">{selectedLog.userAgent || "—"}</Descriptions.Item>
            </Descriptions>
            <div>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6, textTransform: "uppercase" }}>
                Sanitized Metadata (Secrets Auto-Redacted)
              </div>
              <pre className="aop-json-pre">
                {JSON.stringify(selectedLog.metadata || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};

// ============================================================
// A2 — SYSTEM HEALTH, CRON HEARTBEATS & CACHE MONITOR
// ============================================================
export const SystemHealthPanel = ({ isSuperAdmin }) => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshingFx, setRefreshingFx] = useState(false);

  const loadHealth = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/system-health`, {
        headers: getAdminHeaders(),
      });
      setHealth(data);
    } catch (err) {
      message.error(getResponseError(err, "Failed to load system health."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const handleRefreshFx = async () => {
    try {
      setRefreshingFx(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/system-health/refresh-fx`,
        {},
        { headers: getAdminHeaders() }
      );
      message.success(data.message || "FX rates cache refreshed.");
      loadHealth();
    } catch (err) {
      message.error(getResponseError(err, "Failed to refresh FX cache."));
    } finally {
      setRefreshingFx(false);
    }
  };

  if (!health && loading) {
    return (
      <div className="aop-panel" style={{ textAlign: "center", padding: "48px 0" }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="aop-wrap">
      <div className="aop-kpi-grid">
        <div className="aop-kpi-card hero">
          <div className="aop-kpi-label">
            <span>MongoDB Status</span>
            <DatabaseOutlined />
          </div>
          <div className="aop-kpi-val">{health?.database?.state || "—"}</div>
          <div className="aop-kpi-sub">
            Ping latency: {health?.database?.pingMs != null ? `${health.database.pingMs} ms` : "N/A"}
          </div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label">
            <span>Server Uptime</span>
            <ClockCircleOutlined />
          </div>
          <div className="aop-kpi-val ok">{formatUptime(health?.runtime?.uptimeSeconds)}</div>
          <div className="aop-kpi-sub">
            Node {health?.runtime?.nodeVersion} • {health?.runtime?.environment}
          </div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label">
            <span>Memory (Heap Used)</span>
            <CloudServerOutlined />
          </div>
          <div className="aop-kpi-val">{health?.runtime?.memory?.heapUsedMb ?? 0} MB</div>
          <div className="aop-kpi-sub">
            Heap total {health?.runtime?.memory?.heapTotalMb ?? 0} MB • RSS {health?.runtime?.memory?.rssMb ?? 0} MB
          </div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label">
            <span>FX Cache Age</span>
            <SyncOutlined />
          </div>
          <div className={`aop-kpi-val ${health?.caches?.fxRates?.stale ? "warn" : "ok"}`}>
            {health?.caches?.fxRates?.ageHours != null ? `${health.caches.fxRates.ageHours}h` : "Empty"}
          </div>
          <div className="aop-kpi-sub">
            ECB date: {health?.caches?.fxRates?.rateDate || "—"}
          </div>
        </div>
      </div>

      <div className="aop-panel">
        <div className="aop-panel-head">
          <div>
            <h3 className="aop-panel-title"><ClockCircleOutlined /> Background Cron Schedulers</h3>
            <p className="aop-panel-sub">Real-time heartbeats recorded in memory on every cron execution.</p>
          </div>
          <div className="aop-actions">
            <Button icon={<ReloadOutlined />} onClick={loadHealth} loading={loading}>
              Refresh Health
            </Button>
            {isSuperAdmin && (
              <Button type="primary" icon={<SyncOutlined />} onClick={handleRefreshFx} loading={refreshingFx}>
                Refresh FX Cache
              </Button>
            )}
          </div>
        </div>
        <div className="aop-grid-3">
          {(health?.schedulers || []).map((sch) => (
            <div key={sch.name} className="aop-status-card">
              <div className="aop-status-head">
                <span className="aop-status-name">{sch.label}</span>
                <Tag
                  color={
                    sch.status === "OK"
                      ? "success"
                      : sch.status === "ERROR"
                      ? "error"
                      : sch.status === "RUNNING"
                      ? "processing"
                      : "default"
                  }
                >
                  {sch.status}
                </Tag>
              </div>
              <div className="aop-status-meta">{sch.schedule} — {sch.purpose}</div>
              <div className="aop-status-meta">
                Last run:{" "}
                <strong>
                  {sch.lastCompletedAt ? moment(sch.lastCompletedAt).fromNow() : "Waiting for first cycle"}
                </strong>
                {sch.lastDurationMs != null ? ` (${sch.lastDurationMs} ms)` : ""}
              </div>
              <div className="aop-status-meta">Runs: {sch.runCount} • Errors: {sch.errorCount}</div>
              {sch.lastError && <Alert type="error" showIcon message={sch.lastError} />}
            </div>
          ))}
        </div>
      </div>

      <div className="aop-grid-2">
        <div className="aop-panel">
          <div className="aop-panel-head">
            <div>
              <h3 className="aop-panel-title"><DatabaseOutlined /> Data Cache Freshness</h3>
              <p className="aop-panel-sub">Free daily ECB FX rates &amp; MFapi.in India NAV cache health.</p>
            </div>
          </div>
          <div className="aop-status-card" style={{ marginBottom: 10 }}>
            <div className="aop-status-head">
              <span className="aop-status-name">Frankfurter FX Rates (Base INR)</span>
              <Tag color={health?.caches?.fxRates?.stale ? "warning" : "success"}>
                {health?.caches?.fxRates?.stale ? "STALE / EMPTY" : "FRESH"}
              </Tag>
            </div>
            <div className="aop-status-meta">
              Source Date: {health?.caches?.fxRates?.rateDate || "—"} • Age:{" "}
              {health?.caches?.fxRates?.ageHours != null ? `${health.caches.fxRates.ageHours} hrs` : "N/A"}
            </div>
          </div>
          <div className="aop-status-card">
            <div className="aop-status-head">
              <span className="aop-status-name">MFapi.in Mutual Fund NAV Cache</span>
              <Tag color="blue">{health?.caches?.mfNav?.totalSchemes || 0} schemes</Tag>
            </div>
            <div className="aop-status-meta">
              Fresh (&lt;24h): {health?.caches?.mfNav?.freshSchemes || 0} • Stale:{" "}
              {health?.caches?.mfNav?.staleSchemes || 0}
            </div>
          </div>
        </div>

        <div className="aop-panel">
          <div className="aop-panel-head">
            <div>
              <h3 className="aop-panel-title"><SafetyOutlined /> Integration Readiness (Booleans Only)</h3>
              <p className="aop-panel-sub">Zero secret values are ever transmitted to the browser.</p>
            </div>
          </div>
          <div className="aop-grid-2">
            {(health?.integrations || []).map((item) => (
              <div key={item.key} className="aop-status-card">
                <div className="aop-status-head">
                  <span className="aop-status-name" style={{ fontSize: "0.82rem" }}>{item.label}</span>
                  <Tag color={item.configured ? "success" : "default"}>
                    {item.configured ? "READY" : "NOT SET"}
                  </Tag>
                </div>
                <div className="aop-status-meta">{item.note}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// A3 — PLATFORM DAU / WAU / MAU, ADOPTION & CUSTOM DATE-RANGE ANALYTICS
// ============================================================
const ADOPTION_COLORS = ["#2563eb", "#059669", "#0ea5e9", "#7c3aed", "#d97706", "#db2777", "#14b8a6", "#4f46e5", "#ea580c", "#16a34a"];

const METRICS_PRESETS = [
  { key: "1d", label: "Today", days: 1 },
  { key: "7d", label: "7D", days: 7 },
  { key: "30d", label: "30D", days: 30 },
  { key: "90d", label: "90D", days: 90 },
  { key: "365d", label: "1Y", days: 365 },
];

const getPresetDates = (days) => {
  const end = moment();
  const start = moment().subtract(Math.max(0, days - 1), "days");
  return [start, end];
};

export const PlatformAnalyticsPanel = ({ isDark }) => {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activePreset, setActivePreset] = useState("30d");
  const [dateRange, setDateRange] = useState(() => getPresetDates(30));
  const [adoptionMode, setAdoptionMode] = useState("range"); // "range" | "all"

  const loadMetrics = useCallback(
    async (rangeMoments = dateRange, force = false) => {
      try {
        setLoading(true);
        const fromStr = rangeMoments?.[0]?.format("YYYY-MM-DD");
        const toStr = rangeMoments?.[1]?.format("YYYY-MM-DD");
        const params = {
          ...(fromStr ? { from: fromStr } : {}),
          ...(toStr ? { to: toStr } : {}),
          ...(force ? { refresh: "1" } : {}),
        };
        const { data } = await axios.get(`${BASE_URL}/api/v1/admin/platform-metrics`, {
          params,
          headers: getAdminHeaders(),
        });
        setMetrics(data);
      } catch (err) {
        message.error(getResponseError(err, "Failed to load platform analytics."));
      } finally {
        setLoading(false);
      }
    },
    [dateRange]
  );

  useEffect(() => {
    loadMetrics(dateRange, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePresetClick = (preset) => {
    const nextRange = getPresetDates(preset.days);
    setActivePreset(preset.key);
    setDateRange(nextRange);
    loadMetrics(nextRange, false);
  };

  const handleCustomRangeChange = (vals) => {
    if (!vals || !vals[0] || !vals[1]) return;
    setActivePreset("custom");
    setDateRange(vals);
    loadMetrics(vals, false);
  };

  const eng = metrics?.engagement || {};
  const u = metrics?.users || {};
  const rangeMeta = metrics?.range || {};
  const adoptionKey = adoptionMode === "range" ? "inRangeRecords" : "records";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    borderColor: isDark ? "#334155" : "#cbd5e1",
    borderRadius: 10,
    boxShadow: isDark
      ? "0 10px 28px rgba(0, 0, 0, 0.5)"
      : "0 10px 24px rgba(15, 23, 42, 0.12)",
  };

  return (
    <div className="aop-wrap">
      {/* Custom Date Range Filter Toolbar */}
      <div className="aop-panel" style={{ padding: "14px 18px" }}>
        <div className="aop-range-bar">
          <div className="aop-preset-group" role="group" aria-label="Quick date range presets">
            {METRICS_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                className={`aop-preset-btn ${activePreset === p.key ? "active" : ""}`}
                onClick={() => handlePresetClick(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="aop-range-controls">
            <DatePicker.RangePicker
              value={dateRange}
              onChange={handleCustomRangeChange}
              allowClear={false}
              disabledDate={(current) => current && current > moment().endOf("day")}
              format="DD MMM YYYY"
            />
            <Button
              icon={<ReloadOutlined />}
              onClick={() => loadMetrics(dateRange, true)}
              loading={loading}
            >
              Refresh
            </Button>
          </div>
        </div>
        <div className="aop-mini-split">
          <span className="aop-split-pill">
            Window: <strong>{rangeMeta.from || "—"}</strong> → <strong>{rangeMeta.to || "—"}</strong> ({rangeMeta.days || 0}d)
          </span>
          <span className="aop-split-pill">
            Returning Active: <strong>{eng.returningInRange ?? 0}</strong> • New Active: <strong>{eng.newActiveInRange ?? 0}</strong>
          </span>
          <span className="aop-split-pill">
            Active Split — Email: <strong>{eng.emailActiveInRange ?? 0}</strong> • Google: <strong>{eng.googleActiveInRange ?? 0}</strong>
          </span>
        </div>
      </div>

      {/* Primary Engagement KPI Row (Updates with Selected Date Range) */}
      <div className="aop-kpi-grid">
        <div className="aop-kpi-card hero">
          <div className="aop-kpi-label"><span>Active Users (Range)</span></div>
          <div className="aop-kpi-val">{eng.activeInRange ?? 0}</div>
          <div className="aop-kpi-sub">
            Avg DAU: {eng.avgDauInRange ?? 0} / day • {rangeMeta.days ?? 0}d window
          </div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>DAU (Today)</span></div>
          <div className="aop-kpi-val ok">{eng.dauToday ?? 0}</div>
          <div className="aop-kpi-sub">
            Stickiness (DAU/MAU): <strong>{eng.stickinessPct ?? 0}%</strong>
          </div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>WAU (7D) / MAU (30D)</span></div>
          <div className="aop-kpi-val">
            {eng.wau7d ?? 0} / {eng.mau30d ?? 0}
          </div>
          <div className="aop-kpi-sub">
            Total users: {u.total ?? 0} ({u.emailVerifiedPct ?? 0}% email verified)
          </div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>New Signups (Range)</span></div>
          <div className="aop-kpi-val">{u.newInRange ?? 0}</div>
          <div className="aop-kpi-sub">
            Activation rate: <strong>{eng.activationRatePct ?? 0}%</strong> ({eng.activatedNewUsers ?? 0} logged tx)
          </div>
        </div>
      </div>

      {/* Secondary Overall Health KPI Strip */}
      <div className="aop-kpi-grid">
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>Email Verified</span></div>
          <div className="aop-kpi-val ok">{u.emailVerifiedPct ?? 0}%</div>
          <div className="aop-kpi-sub">{u.emailVerified ?? 0} of {u.total ?? 0} users</div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>Phone Verified</span></div>
          <div className="aop-kpi-val">{u.phoneVerifiedPct ?? 0}%</div>
          <div className="aop-kpi-sub">{u.phoneVerified ?? 0} WhatsApp/SMS verified</div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>Signup Split (Range)</span></div>
          <div className="aop-kpi-val">
            {u.newEmailInRange ?? 0} / {u.newGoogleInRange ?? 0}
          </div>
          <div className="aop-kpi-sub">Email vs Google OAuth</div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>Open Tickets</span></div>
          <div className={`aop-kpi-val ${(metrics?.support?.openMessages || 0) > 0 ? "warn" : "ok"}`}>
            {metrics?.support?.openMessages ?? 0}
          </div>
          <div className="aop-kpi-sub">
            Suspended: {u.suspended ?? 0} • Unsub: {u.unsubscribed ?? 0}
          </div>
        </div>
      </div>

      {/* Daily Active Users & New Signups Trend Chart */}
      <div className="aop-panel">
        <div className="aop-panel-head">
          <div>
            <h3 className="aop-panel-title"><BarChartOutlined /> Daily Active Users &amp; New Signups Trend</h3>
            <p className="aop-panel-sub">
              Combines throttled privacy-safe session telemetry
              {eng.activityTelemetryStartedAt ? ` (live since ${eng.activityTelemetryStartedAt})` : ""} with
              historical transaction activity — zero private amounts or notes exposed.
            </p>
          </div>
        </div>
        <div style={{ width: "100%", height: 290 }}>
          {loading && !metrics ? (
            <div style={{ textAlign: "center", paddingTop: 110 }}><Spin /></div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics?.trend || []} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <defs>
                  <linearGradient id="dauGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="signupGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#243044" : "#e2e8f0"} />
                <XAxis dataKey="label" tick={{ fill: isDark ? "#cbd5e1" : "#475569", fontSize: 11 }} minTickGap={18} />
                <YAxis allowDecimals={false} tick={{ fill: isDark ? "#cbd5e1" : "#475569", fontSize: 11 }} />
                <RechartsTooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: isDark ? "#f8fafc" : "#0f172a", fontWeight: 700, marginBottom: 4 }}
                  itemStyle={{ fontWeight: 600 }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.dayKey || ""}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="activeUsers"
                  name="Active Users"
                  stroke="#2563eb"
                  strokeWidth={2}
                  fill="url(#dauGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="newSignups"
                  name="New Signups"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#signupGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Feature Adoption Bar Chart (Toggle Selected Range vs All-Time) */}
      <div className="aop-panel">
        <div className="aop-panel-head">
          <div>
            <h3 className="aop-panel-title"><BarChartOutlined /> Privacy-Safe Feature Adoption Across Modules</h3>
            <p className="aop-panel-sub">
              {adoptionMode === "range"
                ? `Records created between ${rangeMeta.from || "—"} and ${rangeMeta.to || "—"}.`
                : "All-time cumulative records across ExpensePro."}
            </p>
          </div>
          <Segmented
            value={adoptionMode}
            onChange={setAdoptionMode}
            options={[
              { label: "Selected Range", value: "range" },
              { label: "All-Time", value: "all" },
            ]}
          />
        </div>

        <div style={{ width: "100%", height: 340 }}>
          {loading && !metrics ? (
            <div style={{ textAlign: "center", paddingTop: 120 }}><Spin /></div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics?.adoption || []}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 20, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#243044" : "#e2e8f0"} />
                <XAxis type="number" tick={{ fill: isDark ? "#cbd5e1" : "#475569", fontSize: 12 }} />
                <YAxis
                  type="category"
                  dataKey="module"
                  width={130}
                  tick={{ fill: isDark ? "#e2e8f0" : "#1e293b", fontSize: 12 }}
                />
                <RechartsTooltip
                  cursor={{
                    fill: isDark ? "rgba(148, 163, 184, 0.1)" : "rgba(37, 99, 235, 0.06)",
                  }}
                  contentStyle={tooltipStyle}
                  labelStyle={{
                    color: isDark ? "#f8fafc" : "#0f172a",
                    fontWeight: 700,
                    marginBottom: 4,
                  }}
                  itemStyle={{
                    color: isDark ? "#60a5fa" : "#1d4ed8",
                    fontWeight: 600,
                  }}
                />
                <Bar
                  dataKey={adoptionKey}
                  name={adoptionMode === "range" ? "In-Range Records" : "Total Records"}
                  radius={[0, 6, 6, 0]}
                >
                  {(metrics?.adoption || []).map((_, idx) => (
                    <Cell key={idx} fill={ADOPTION_COLORS[idx % ADOPTION_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Combined Range + Cumulative Adoption Table */}
      <div className="aop-panel">
        <Table
          rowKey="module"
          size="small"
          pagination={false}
          dataSource={metrics?.adoption || []}
          scroll={{ x: "max-content" }}
          columns={[
            { title: "Feature Module", dataIndex: "module", key: "module", render: (v) => <strong>{v}</strong> },
            { title: "Range Records", dataIndex: "inRangeRecords", key: "inRangeRecords" },
            { title: "Range Users", dataIndex: "inRangeUsers", key: "inRangeUsers" },
            { title: "All-Time Records", dataIndex: "records", key: "records" },
            { title: "All-Time Users / Groups", dataIndex: "users", key: "users" },
            {
              title: "Overall Adoption",
              dataIndex: "adoptionPct",
              key: "adoptionPct",
              render: (v) => (v == null ? <Tag>Group Metric</Tag> : <Tag color="blue">{v}%</Tag>),
            },
          ]}
        />
      </div>
    </div>
  );
};

// ============================================================
// B1 — ACTIVE ADMIN SESSIONS & SECURITY CENTER
// ============================================================
export const SecuritySessionsPanel = ({ isSuperAdmin }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadSecurity = useCallback(async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${BASE_URL}/api/v1/admin/security/summary`, {
        headers: getAdminHeaders(),
      });
      setData(res.data);
    } catch (err) {
      message.error(getResponseError(err, "Failed to load security center."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSecurity();
  }, [loadSecurity]);

  const handleRevoke = async (sessionId) => {
    try {
      const res = await axios.delete(`${BASE_URL}/api/v1/admin/sessions/${sessionId}`, {
        headers: getAdminHeaders(),
      });
      message.success(res.data.message || "Session revoked.");
      loadSecurity();
    } catch (err) {
      message.error(getResponseError(err, "Failed to revoke session."));
    }
  };

  const handleRevokeAllOwn = async () => {
    try {
      const res = await axios.post(
        `${BASE_URL}/api/v1/admin/sessions/revoke-all`,
        {},
        { headers: getAdminHeaders() }
      );
      message.success(res.data.message || "All your refresh sessions revoked.");
      loadSecurity();
    } catch (err) {
      message.error(getResponseError(err, "Failed to revoke sessions."));
    }
  };

  const s = data?.summary || {};

  return (
    <div className="aop-wrap">
      <div className="aop-kpi-grid">
        <div className="aop-kpi-card hero">
          <div className="aop-kpi-label"><span>Active Sessions</span><LockOutlined /></div>
          <div className="aop-kpi-val">{s.activeSessions ?? 0}</div>
          <div className="aop-kpi-sub">{data?.scope === "ALL" ? "Across all admins" : "Your active devices"}</div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>2FA Adoption</span><SafetyOutlined /></div>
          <div className={`aop-kpi-val ${(s.twoFactorAdoptionPct || 0) >= 80 ? "ok" : "warn"}`}>
            {s.twoFactorAdoptionPct ?? 0}%
          </div>
          <div className="aop-kpi-sub">
            {s.twoFactorEnabledAdmins ?? 0} / {s.activeAdmins ?? 0} active admins enrolled
          </div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>Failed Logins (24h)</span></div>
          <div className={`aop-kpi-val ${(s.failedLogins24h || 0) > 0 ? "err" : "ok"}`}>
            {s.failedLogins24h ?? 0}
          </div>
          <div className="aop-kpi-sub">Recorded in immutable audit log</div>
        </div>
        <div className="aop-kpi-card">
          <div className="aop-kpi-label"><span>Audit Events (24h)</span></div>
          <div className="aop-kpi-val">{s.auditEvents24h ?? 0}</div>
          <div className="aop-kpi-sub">Pending admin req: {s.pendingRequests ?? 0}</div>
        </div>
      </div>

      <div className="aop-panel">
        <div className="aop-panel-head">
          <div>
            <h3 className="aop-panel-title"><LockOutlined /> Active Refresh Token Sessions</h3>
            <p className="aop-panel-sub">
              Token hashes are NEVER exposed. Revoking forces re-authentication on next token refresh.
            </p>
          </div>
          <div className="aop-actions">
            <Button icon={<ReloadOutlined />} onClick={loadSecurity} loading={loading}>
              Refresh
            </Button>
            <Popconfirm
              title="Revoke all of your active refresh sessions?"
              onConfirm={handleRevokeAllOwn}
              okText="Revoke All"
              okButtonProps={{ danger: true }}
            >
              <Button danger icon={<DeleteOutlined />}>Revoke My Sessions</Button>
            </Popconfirm>
          </div>
        </div>

        {(data?.sessions || []).length === 0 ? (
          <Empty description="No active refresh token sessions found." />
        ) : (
          data.sessions.map((sess) => (
            <div key={sess.sessionId} className="aop-session-card">
              <div style={{ minWidth: 0 }}>
                <div className="aop-status-name">
                  {sess.device}{" "}
                  {sess.isOwnSession && <Tag color="blue">Your Account</Tag>}
                  {isSuperAdmin && (
                    <Tag color={sess.adminRole === "SUPER_ADMIN" ? "gold" : "default"}>
                      {sess.adminRole}
                    </Tag>
                  )}
                </div>
                <div className="aop-status-meta">
                  {sess.adminName} ({sess.adminEmail}) • IP: {sess.ip} • Issued:{" "}
                  {moment(sess.createdAt).fromNow()} • Expires: {moment(sess.expiresAt).format("DD MMM, HH:mm")}
                </div>
              </div>
              <Popconfirm
                title="Revoke this session?"
                onConfirm={() => handleRevoke(sess.sessionId)}
                okText="Revoke"
                okButtonProps={{ danger: true }}
              >
                <Button size="small" danger icon={<StopOutlined />}>Revoke</Button>
              </Popconfirm>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ============================================================
// B2 — DYNAMIC FEATURE FLAGS PANEL (SUPER ADMIN ONLY)
// ============================================================
export const FeatureFlagsPanel = () => {
  const [flags, setFlags] = useState({});
  const [definitions, setDefinitions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState(null);
  const [bannerDraft, setBannerDraft] = useState("");

  const loadFlags = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/feature-flags`, {
        headers: getAdminHeaders(),
      });
      setFlags(data.flags || {});
      setDefinitions(data.definitions || []);
      setBannerDraft(data.flags?.maintenanceBannerText || "");
    } catch (err) {
      message.error(getResponseError(err, "Failed to load feature flags."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFlags();
  }, [loadFlags]);

  const applyPatch = async (patch, successMsg, targetKey = null) => {
    try {
      setSavingKey(targetKey || Object.keys(patch)[0] || "__all__");
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/admin/feature-flags`,
        { flags: patch },
        { headers: getAdminHeaders() }
      );
      setFlags(data.flags || {});
      message.success(successMsg || "Feature flags updated & audited.");
    } catch (err) {
      message.error(getResponseError(err, "Failed to update feature flags."));
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="aop-wrap">
      <div className="aop-panel">
        <div className="aop-panel-head">
          <div>
            <h3 className="aop-panel-title"><FlagOutlined /> Dynamic Feature Flags &amp; Kill-Switches</h3>
            <p className="aop-panel-sub">
              Stored in MongoDB (<code>app_configs</code>) with a 30s server cache &amp; instant invalidation.
              Every change is written to the immutable Audit Log.
            </p>
          </div>
          <Button icon={<ReloadOutlined />} onClick={loadFlags} loading={loading}>Refresh</Button>
        </div>

        {loading && definitions.length === 0 ? (
          <div style={{ textAlign: "center", padding: "36px 0" }}><Spin /></div>
        ) : (
          definitions.map((def) => {
            if (def.type === "text") {
              return (
                <div key={def.key} className="aop-flag-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
                  <div className="aop-flag-info">
                    <div className="aop-flag-title">
                      {def.label} <Tag>{def.category}</Tag>
                    </div>
                    <div className="aop-flag-desc">{def.description}</div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Input
                      value={bannerDraft}
                      onChange={(e) => setBannerDraft(e.target.value)}
                      maxLength={220}
                      placeholder="e.g., Scheduled maintenance tonight 11:30 PM – 12:00 AM IST"
                      style={{ flex: 1, minWidth: 220 }}
                    />
                    <Button
                      type="primary"
                      loading={savingKey === def.key}
                      disabled={savingKey !== null && savingKey !== def.key}
                      onClick={() => applyPatch({ [def.key]: bannerDraft }, "Banner message saved.", def.key)}
                    >
                      Save Message
                    </Button>
                  </div>
                </div>
              );
            }

            const checked = Boolean(flags[def.key]);
            const isThisSaving = savingKey === def.key;
            const toggleSwitch = (
              <Switch
                checked={checked}
                loading={isThisSaving}
                disabled={savingKey !== null && !isThisSaving}
                onChange={(nextVal) =>
                  applyPatch(
                    { [def.key]: nextVal },
                    `${def.label} ${nextVal ? "enabled" : "disabled"}.`,
                    def.key
                  )
                }
              />
            );

            return (
              <div key={def.key} className="aop-flag-row">
                <div className="aop-flag-info">
                  <div className="aop-flag-title">
                    {def.label}
                    <Tag color={def.category.startsWith("Phase") ? "purple" : "blue"}>{def.category}</Tag>
                    {def.risk === "high" && <Tag color="error">High Impact</Tag>}
                  </div>
                  <div className="aop-flag-desc">{def.description}</div>
                </div>
                {def.risk === "high" ? (
                  <Popconfirm
                    title={`Confirm toggling "${def.label}" ${checked ? "OFF" : "ON"}?`}
                    onConfirm={() =>
                      applyPatch(
                        { [def.key]: !checked },
                        `${def.label} ${!checked ? "enabled" : "disabled"}.`,
                        def.key
                      )
                    }
                    okText="Confirm"
                    disabled={savingKey !== null && !isThisSaving}
                  >
                    <Switch
                      checked={checked}
                      loading={isThisSaving}
                      disabled={savingKey !== null && !isThisSaving}
                    />
                  </Popconfirm>
                ) : (
                  toggleSwitch
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// ============================================================
// C1 — PRIVACY-SAFE USER 360° DRAWER + SUSPEND / UNSUSPEND
// ============================================================
export const User360Drawer = ({ userId, open, onClose, isSuperAdmin, onStatusChanged }) => {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [suspendModalOpen, setSuspendModalOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadSummary = useCallback(async () => {
    if (!userId || !open) return;
    try {
      setLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/users/${userId}/summary`, {
        headers: getAdminHeaders(),
      });
      setSummary(data);
    } catch (err) {
      message.error(getResponseError(err, "Failed to load user summary."));
    } finally {
      setLoading(false);
    }
  }, [userId, open]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleSuspend = async () => {
    if (suspendReason.trim().length < 5) {
      message.warning("Please enter a suspension reason (at least 5 characters).");
      return;
    }
    try {
      setSubmitting(true);
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/admin/users/${userId}/suspend`,
        { reason: suspendReason.trim() },
        { headers: getAdminHeaders() }
      );
      message.success(data.message);
      setSuspendModalOpen(false);
      setSuspendReason("");
      loadSummary();
      onStatusChanged?.();
    } catch (err) {
      message.error(getResponseError(err, "Failed to suspend account."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnsuspend = async () => {
    try {
      setSubmitting(true);
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/admin/users/${userId}/unsuspend`,
        {},
        { headers: getAdminHeaders() }
      );
      message.success(data.message);
      loadSummary();
      onStatusChanged?.();
    } catch (err) {
      message.error(getResponseError(err, "Failed to reactivate account."));
    } finally {
      setSubmitting(false);
    }
  };

  const p = summary?.profile;
  const f = summary?.featureUsage || {};

  return (
    <>
      <Drawer
        title="User 360° Privacy-Safe Summary"
        placement="right"
        width={480}
        open={open}
        onClose={onClose}
      >
        {loading || !summary ? (
          <div style={{ textAlign: "center", padding: "48px 0" }}><Spin /></div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Alert
              type="info"
              showIcon
              message={summary.privacyNotice}
            />

            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="Name"><strong>{p.name}</strong></Descriptions.Item>
              <Descriptions.Item label="Email">{p.email}</Descriptions.Item>
              <Descriptions.Item label="Phone">{p.phone}</Descriptions.Item>
              <Descriptions.Item label="Auth Provider">
                <Tag color={p.registeredWith === "GOOGLE" ? "green" : "blue"}>{p.registeredWith}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Verification">
                <Tag color={p.isEmailVerified ? "success" : "default"}>
                  Email {p.isEmailVerified ? "Verified" : "Unverified"}
                </Tag>
                <Tag color={p.isPhoneVerified ? "success" : "default"}>
                  Phone {p.isPhoneVerified ? "Verified" : "Unverified"}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Account Status">
                {p.isSuspended ? (
                  <Tag color="error">Suspended — {p.suspendedReason}</Tag>
                ) : (
                  <Tag color="success">Active</Tag>
                )}
                {p.deletionRequest && <Tag color="warning">Deletion Pending</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="Preferences">
                {p.preferredCurrency} • {p.numberFormat} • Updates: {p.productUpdatesEnabled ? "ON" : "Unsubscribed"}
              </Descriptions.Item>
              <Descriptions.Item label="Joined">
                {moment(p.createdAt).format("DD MMM YYYY, HH:mm")}
              </Descriptions.Item>
              <Descriptions.Item label="Active User Sessions">{p.activeSessions}</Descriptions.Item>
            </Descriptions>

            <div>
              <div style={{ fontWeight: 700, fontSize: 12, textTransform: "uppercase" }}>
                Module Usage (Counts Only)
              </div>
              <div className="aop-u360-stats">
                <div className="aop-u360-chip"><span>Transactions</span><strong>{f.transactions ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Accounts</span><strong>{f.accounts ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Budgets</span><strong>{f.budgets ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Bills</span><strong>{f.bills ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Goals</span><strong>{f.goals ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Recurring</span><strong>{f.recurring ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Debts</span><strong>{f.debts ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Mutual Funds</span><strong>{f.mutualFunds ?? 0}</strong></div>
                <div className="aop-u360-chip"><span>Push Devices</span><strong>{f.pushDevices ?? 0}</strong></div>
              </div>
            </div>

            {isSuperAdmin && (
              <div style={{ display: "flex", gap: 10, paddingTop: 6 }}>
                {p.isSuspended ? (
                  <Popconfirm title="Reactivate this user account?" onConfirm={handleUnsuspend}>
                    <Button type="primary" icon={<UndoOutlined />} loading={submitting} block>
                      Unsuspend Account
                    </Button>
                  </Popconfirm>
                ) : (
                  <Button danger icon={<StopOutlined />} onClick={() => setSuspendModalOpen(true)} block>
                    Suspend Account &amp; Revoke Sessions
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        title="Suspend User Account"
        open={suspendModalOpen}
        onCancel={() => setSuspendModalOpen(false)}
        onOk={handleSuspend}
        okText="Suspend Account"
        okButtonProps={{ danger: true, loading: submitting }}
      >
        <p style={{ marginBottom: 10 }}>
          Suspending immediately blocks API access, revokes active refresh sessions, and writes an immutable audit log entry.
        </p>
        <Input.TextArea
          rows={3}
          value={suspendReason}
          onChange={(e) => setSuspendReason(e.target.value)}
          placeholder="Mandatory reason (e.g., Spam abuse / security investigation)..."
          maxLength={300}
        />
      </Modal>
    </>
  );
};

// ============================================================
// C3 — ADMIN GLOBAL COMMAND PALETTE (Ctrl+K / Cmd+K)
// ============================================================
export const AdminCommandPalette = ({
  open,
  onClose,
  onNavigateTab,
  isSuperAdmin,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const commands = useMemo(() => {
    const base = [
      { id: "users", group: "Oversight", label: "Overview & Users", desc: "Directory, turnover & charts", icon: <TeamOutlined />, run: () => onNavigateTab("users") },
      { id: "platform-analytics", group: "Observability", label: "Platform Analytics", desc: "Feature adoption & verification funnel", icon: <BarChartOutlined />, run: () => onNavigateTab("platform-analytics") },
      { id: "system-health", group: "Observability", label: "System Health", desc: "MongoDB ping, cron heartbeats & caches", icon: <CloudServerOutlined />, run: () => onNavigateTab("system-health") },
      { id: "audit-logs", group: "Governance", label: "Audit Logs", desc: "Immutable admin action trail", icon: <FileSearchOutlined />, run: () => onNavigateTab("audit-logs") },
      { id: "security", group: "Governance", label: "Security & Sessions", desc: "Active refresh tokens & 2FA rate", icon: <LockOutlined />, run: () => onNavigateTab("security") },
      { id: "requests", group: "Oversight", label: "Admin Management", desc: "Approve requests & roles", icon: <SafetyCertificateOutlined />, run: () => onNavigateTab("requests") },
      { id: "messages", group: "Oversight", label: "Contact Inbox", desc: "User inquiries & ticket statuses", icon: <InboxOutlined />, run: () => onNavigateTab("messages") },
      { id: "profile", group: "Account", label: "Admin Profile", desc: "Phone verification & TOTP 2FA", icon: <ProfileOutlined />, run: () => onNavigateTab("profile") },
      { id: "theme", group: "Actions", label: "Toggle Light / Dark Theme", desc: "Switch console appearance", icon: <BulbOutlined />, run: onToggleTheme },
    ];
    if (isSuperAdmin) {
      base.splice(5, 0,
        { id: "feature-flags", group: "Super Admin", label: "Feature Flags", desc: "Maintenance banner & kill-switches", icon: <FlagOutlined />, run: () => onNavigateTab("feature-flags") },
        { id: "deletions", group: "Super Admin", label: "Deletion Requests", desc: "Scheduled 7-day DPDP deletions", icon: <UserDeleteOutlined />, run: () => onNavigateTab("deletions") },
        { id: "announcements", group: "Super Admin", label: "Announcements", desc: "Verified batch email campaigns", icon: <MailOutlined />, run: () => onNavigateTab("announcements") },
        { id: "selected-announcement", group: "Super Admin", label: "Send Selected Email", desc: "Targeted announcement preview", icon: <SendOutlined />, run: () => onNavigateTab("selected-announcement") }
      );
    }
    return base;
  }, [isSuperAdmin, onNavigateTab, onToggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.desc.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  if (!open) return null;

  return (
    <div className="cmdk-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Admin Command Palette">
      <div className="cmdk-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="cmdk-search-row">
          <SearchOutlined className="cmdk-search-icon" />
          <input
            ref={inputRef}
            className="cmdk-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Jump to Admin module or action..."
          />
          <button type="button" className="cmdk-esc" onClick={onClose}>ESC</button>
        </div>
        <div className="cmdk-list">
          {filtered.length === 0 ? (
            <div className="cmdk-empty">No matching admin commands.</div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                className="cmdk-item"
                onClick={() => {
                  item.run();
                  onClose();
                }}
              >
                <div className="cmdk-item-left">
                  <span className="cmdk-item-icon">{item.icon}</span>
                  <div>
                    <div className="cmdk-item-title">{item.label}</div>
                    <div className="cmdk-item-desc">{item.desc}</div>
                  </div>
                </div>
                <span className="cmdk-item-hint">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
