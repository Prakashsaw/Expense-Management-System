import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Tag,
  Empty,
  Spin,
  Popconfirm,
  Tooltip,
  Alert,
  message,
} from "antd";
import {
  PlusOutlined,
  SyncOutlined,
  EditOutlined,
  DeleteOutlined,
  RiseOutlined,
  FallOutlined,
  FundOutlined,
  CalendarOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  Legend,
} from "recharts";
import Layout from "../../components/Layout/Layout";
import { useApiWithMessage } from "../../hooks/useApi";
import { useTheme } from "../../contexts/ThemeContext";
import { useCurrency } from "../../contexts/CurrencyContext";
import {
  formatCurrency,
  getActiveCurrencySymbol,
  toInputAmount,
  fromInputAmount,
  parseCurrencyInput,
} from "../../utils/formatters";
import "./InvestmentsTracker.css";

const { Option } = Select;

const PIE_COLORS = [
  "#10b981",
  "#2563eb",
  "#7c3aed",
  "#0284c7",
  "#d97706",
  "#ec4899",
  "#0d9488",
  "#6366f1",
];

const InvestmentsTracker = () => {
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState(null);
  const [saving, setSaving] = useState(false);

  // Live MFapi.in scheme search inside Add Modal
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [navPreview, setNavPreview] = useState(null);
  const [selectedSchemeMeta, setSelectedSchemeMeta] = useState(null);
  const [openPopId, setOpenPopId] = useState(null);
  const searchTimerRef = useRef(null);

  const [form] = Form.useForm();
  const { request } = useApiWithMessage();
  const { isDark } = useTheme();
  const { preferredCurrency, fxRates } = useCurrency();
  const currencySymbol = getActiveCurrencySymbol(preferredCurrency);

  const fetchPortfolio = useCallback(
    async ({ refresh = false } = {}) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      const res = await request(
        {
          url: `/api/v1/investments/portfolio?refresh=${refresh ? "true" : "false"}`,
          method: "GET",
          requiresAuth: true,
        },
        { showSuccess: false, showError: true }
      );
      setLoading(false);
      setRefreshing(false);
      if (res.data?.status === "success") {
        setPortfolio(res.data);
        if (refresh) message.success("Live AMFI NAVs refreshed!");
      }
    },
    [request]
  );

  useEffect(() => {
    fetchPortfolio();
  }, [fetchPortfolio]);

  const handleSchemeSearch = (value) => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!value || value.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      setSearching(true);
      const res = await request(
        {
          url: `/api/v1/investments/search?q=${encodeURIComponent(value.trim())}`,
          method: "GET",
          requiresAuth: true,
        },
        { showSuccess: false, showError: false }
      );
      setSearching(false);
      if (res.data?.status === "success") {
        setSearchResults(res.data.results || []);
      }
    }, 350);
  };

  const handleSelectScheme = async (schemeCode) => {
    const match = searchResults.find((r) => r.schemeCode === schemeCode);
    setSelectedSchemeMeta(match || { schemeCode, schemeName: "" });
    setNavPreview(null);
    const res = await request(
      {
        url: `/api/v1/investments/nav/${encodeURIComponent(schemeCode)}`,
        method: "GET",
        requiresAuth: true,
      },
      { showSuccess: false, showError: false }
    );
    if (res.data?.status === "success" && res.data.navInfo) {
      setNavPreview(res.data.navInfo);
      setSelectedSchemeMeta({
        schemeCode,
        schemeName: res.data.navInfo.schemeName || match?.schemeName || "",
        fundHouse: res.data.navInfo.fundHouse || "",
      });
    }
  };

  const openCreateModal = () => {
    setEditingHolding(null);
    setSearchResults([]);
    setNavPreview(null);
    setSelectedSchemeMeta(null);
    form.resetFields();
    form.setFieldsValue({ monthlySip: 0 });
    setModalOpen(true);
  };

  const openEditModal = (h) => {
    setEditingHolding(h);
    setNavPreview(null);
    setSelectedSchemeMeta({
      schemeCode: h.schemeCode,
      schemeName: h.schemeName,
      fundHouse: h.fundHouse,
    });
    form.setFieldsValue({
      schemeCode: h.schemeCode,
      units: h.units,
      investedAmount: toInputAmount(h.investedAmount, preferredCurrency, fxRates),
      monthlySip: toInputAmount(h.monthlySip || 0, preferredCurrency, fxRates),
      sipDay: h.sipDay || undefined,
      folioLast4: h.folioLast4 || "",
      notes: h.notes || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (values) => {
    setSaving(true);
    try {
      const payload = {
        schemeCode: editingHolding ? editingHolding.schemeCode : values.schemeCode,
        schemeName: selectedSchemeMeta?.schemeName || "",
        fundHouse: selectedSchemeMeta?.fundHouse || "",
        units: Number(values.units),
        investedAmount: fromInputAmount(values.investedAmount, preferredCurrency, fxRates),
        monthlySip: fromInputAmount(values.monthlySip || 0, preferredCurrency, fxRates),
        sipDay: values.sipDay || null,
        folioLast4: values.folioLast4 || "",
        notes: values.notes || "",
      };

      const isEdit = Boolean(editingHolding);
      const res = await request(
        {
          url: isEdit
            ? `/api/v1/investments/${editingHolding.holdingId}`
            : "/api/v1/investments/create",
          method: isEdit ? "PUT" : "POST",
          data: payload,
          requiresAuth: true,
        },
        {
          successMessage: isEdit ? "Holding updated!" : "Mutual fund holding added!",
          showError: true,
        }
      );

      if (!res.error) {
        setModalOpen(false);
        setEditingHolding(null);
        form.resetFields();
        fetchPortfolio();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (holdingId) => {
    const res = await request(
      { url: `/api/v1/investments/${holdingId}`, method: "DELETE", requiresAuth: true },
      { successMessage: "Holding deleted.", showError: true }
    );
    if (!res.error) fetchPortfolio();
  };

  const holdings = portfolio?.holdings || [];
  const summary = portfolio?.summary || {};
  const allocationChart = portfolio?.allocationChart || [];
  const isOverallGain = (summary.totalGain || 0) >= 0;

  return (
    <Layout>
      <div className="inv-page">
        {/* Hero */}
        <div className="inv-hero">
          <div>
            <h2>Mutual Funds &amp; SIP Tracker</h2>
            <p>
              Track Indian Mutual Fund &amp; SIP holdings with live daily AMFI NAVs powered by free{" "}
              <strong>MFapi.in</strong> (cached 24h in MongoDB — zero API keys or cost).
            </p>
          </div>
          <div className="inv-hero-actions">
            <Button
              size="large"
              icon={<SyncOutlined spin={refreshing} />}
              onClick={() => fetchPortfolio({ refresh: true })}
            >
              Refresh NAVs
            </Button>
            <Button
              type="primary"
              size="large"
              icon={<PlusOutlined />}
              onClick={openCreateModal}
            >
              Add Fund / SIP
            </Button>
          </div>
        </div>

        {loading && !portfolio ? (
          <div style={{ textAlign: "center", padding: "64px 0" }}>
            <Spin size="large" tip="Loading live AMFI NAVs..." />
          </div>
        ) : (
          <>
            {/* KPIs */}
            <div className="inv-kpi-grid">
              <div className="inv-kpi-card hero">
                <span className="inv-kpi-label">Current Value</span>
                <span className="inv-kpi-val">
                  {formatCurrency(summary.totalCurrentValue || 0)}
                </span>
                <span className="inv-kpi-sub">
                  {summary.holdingCount || 0} fund holding{summary.holdingCount === 1 ? "" : "s"}
                </span>
              </div>

              <div className="inv-kpi-card">
                <span className="inv-kpi-label">Total Invested</span>
                <span className="inv-kpi-val">
                  {formatCurrency(summary.totalInvested || 0)}
                </span>
                <span className="inv-kpi-sub">Principal cost basis</span>
              </div>

              <div className="inv-kpi-card">
                <span className="inv-kpi-label">Total Gain / Loss</span>
                <span className={`inv-kpi-val ${isOverallGain ? "pos" : "neg"}`}>
                  {isOverallGain ? "+" : ""}
                  {formatCurrency(summary.totalGain || 0)}
                </span>
                <span className="inv-kpi-sub">
                  {isOverallGain ? "+" : ""}
                  {(summary.totalReturnPct || 0).toFixed(2)}% absolute return
                </span>
              </div>

              <div className="inv-kpi-card">
                <span className="inv-kpi-label">Active Monthly SIP</span>
                <span className="inv-kpi-val">
                  {formatCurrency(summary.totalMonthlySip || 0)}
                </span>
                <span className="inv-kpi-sub">Total recurring SIP commitment</span>
              </div>
            </div>

            {summary.staleCount > 0 && (
              <Alert
                type="warning"
                showIcon
                style={{ borderRadius: 10 }}
                message={`Showing last cached NAV for ${summary.staleCount} scheme${
                  summary.staleCount > 1 ? "s" : ""
                } (MFapi.in temporarily unreachable). Click Refresh NAVs later.`}
              />
            )}

            {holdings.length === 0 ? (
              <div className="inv-panel">
                <Empty
                  description="No Mutual Funds or SIPs added yet. Search any Indian scheme (e.g., Parag Parikh Flexi Cap, Nifty 50 Index, Nippon Small Cap)!"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                >
                  <Button type="primary" icon={<FundOutlined />} onClick={openCreateModal}>
                    Add Your First Mutual Fund
                  </Button>
                </Empty>
              </div>
            ) : (
              <>
                {/* Allocation Donut Chart */}
                {allocationChart.length > 0 && (
                  <div className="inv-panel">
                    <div className="inv-panel-head">
                      <h3>Portfolio Allocation</h3>
                      <Tag color="blue" style={{ margin: 0 }}>
                        {holdings.length} Scheme{holdings.length === 1 ? "" : "s"}
                      </Tag>
                    </div>
                    <ResponsiveContainer width="100%" height={270}>
                      <PieChart>
                        <Pie
                          data={allocationChart}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={62}
                          outerRadius={96}
                          paddingAngle={3}
                        >
                          {allocationChart.map((_, idx) => (
                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip
                          formatter={(val, name, props) => [
                            `${formatCurrency(val)} (${props?.payload?.allocationPct || 0}%)`,
                            props?.payload?.fullName || name,
                          ]}
                          itemStyle={{
                            color: isDark ? "#f8fafc" : "#0f172a",
                            fontWeight: 600,
                          }}
                          contentStyle={{
                            background: isDark ? "#1e293b" : "#ffffff",
                            borderColor: isDark ? "#475569" : "#e2e8f0",
                            borderRadius: 10,
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Holdings Grid */}
                <div>
                  <h3 className="inv-section-heading">Holdings ({holdings.length})</h3>
                  <div className="inv-cards-grid">
                    {holdings.map((h) => {
                      const isGain = h.gain >= 0;
                      return (
                        <div key={h.holdingId} className={`inv-card ${isGain ? "" : "loss"}`}>
                          <div className="inv-card-top">
                            <div>
                              <h4>{h.schemeName}</h4>
                              <span className="inv-card-sub">
                                {h.fundHouse || `AMFI #${h.schemeCode}`}
                                {h.folioLast4 ? ` • Folio •••• ${h.folioLast4}` : ""}
                              </span>
                            </div>
                            <Tag color="blue" style={{ margin: 0, flexShrink: 0 }}>
                              {h.allocationPct}%
                            </Tag>
                          </div>

                          <div className="inv-val-row">
                            <span className="inv-val-main">{formatCurrency(h.currentValue)}</span>
                            <Tag
                              color={isGain ? "success" : "error"}
                              icon={isGain ? <RiseOutlined /> : <FallOutlined />}
                              style={{ margin: 0, fontWeight: 700 }}
                            >
                              {isGain ? "+" : ""}
                              {formatCurrency(h.gain)} ({isGain ? "+" : ""}
                              {h.returnPct.toFixed(1)}%)
                            </Tag>
                          </div>

                          <div className="inv-meta-grid">
                            <div>
                              <span>Live NAV</span>
                              <strong>
                                {h.latestNav > 0
                                  ? formatCurrency(h.latestNav, { decimals: true })
                                  : "N/A"}
                              </strong>
                            </div>
                            <div>
                              <span>Units</span>
                              <strong>{Number(h.units).toFixed(3)}</strong>
                            </div>
                            <div>
                              <span>Invested</span>
                              <strong>{formatCurrency(h.investedAmount)}</strong>
                            </div>
                          </div>

                          <div className="inv-card-actions">
                            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                              {h.monthlySip > 0 ? (
                                <>
                                  <CalendarOutlined /> SIP {formatCurrency(h.monthlySip)}/mo
                                  {h.sipDay ? ` • Day ${h.sipDay}` : ""}
                                </>
                              ) : h.navDate ? (
                                `NAV as of ${h.navDate}`
                              ) : (
                                `AMFI #${h.schemeCode}`
                              )}
                            </span>

                            <div style={{ display: "flex", gap: 4 }}>
                              <Button
                                size="small"
                                type="text"
                                icon={<EditOutlined />}
                                onClick={() => openEditModal(h)}
                              >
                                Edit
                              </Button>
                              <Tooltip
                                placement="bottom"
                                open={openPopId === h.holdingId ? false : undefined}
                                title="Delete holding"
                              >
                                <span style={{ display: "inline-flex" }}>
                                  <Popconfirm
                                    placement="top"
                                    open={openPopId === h.holdingId}
                                    onOpenChange={(isOpen) =>
                                      setOpenPopId(isOpen ? h.holdingId : null)
                                    }
                                    title={
                                      <div style={{ maxWidth: 220 }}>
                                        <div style={{ fontWeight: 700, marginBottom: 4 }}>
                                          Delete this holding?
                                        </div>
                                        <div style={{ fontSize: 12, opacity: 0.85 }}>
                                          Removes this tracked scheme from your portfolio.
                                        </div>
                                      </div>
                                    }
                                    okText="Delete"
                                    okButtonProps={{ danger: true }}
                                    onConfirm={() => {
                                      setOpenPopId(null);
                                      handleDelete(h.holdingId);
                                    }}
                                  >
                                    <Button
                                      size="small"
                                      type="text"
                                      danger
                                      icon={<DeleteOutlined />}
                                    />
                                  </Popconfirm>
                                </span>
                              </Tooltip>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* Add / Edit Modal */}
        <Modal
          title={editingHolding ? "Edit Mutual Fund Holding" : "Add Mutual Fund / SIP"}
          open={modalOpen}
          style={{ top: 24 }}
          onCancel={() => {
            setModalOpen(false);
            setEditingHolding(null);
            form.resetFields();
          }}
          destroyOnClose
          width={560}
          footer={[
            <Button key="cancel" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>,
            <Button key="save" type="primary" loading={saving} onClick={() => form.submit()}>
              {editingHolding ? "Save Changes" : "Add Holding"}
            </Button>,
          ]}
        >
          <Form form={form} layout="vertical" onFinish={handleSave}>
            {!editingHolding ? (
              <Form.Item
                label="Search Mutual Fund Scheme (AMFI / MFapi.in)"
                name="schemeCode"
                rules={[{ required: true, message: "Search and select a scheme" }]}
              >
                <Select
                  showSearch
                  size="large"
                  placeholder="Type e.g. Parag Parikh, Nifty 50, SBI Bluechip..."
                  filterOption={false}
                  onSearch={handleSchemeSearch}
                  onSelect={handleSelectScheme}
                  notFoundContent={
                    searching ? <Spin size="small" /> : "Type at least 2 characters to search"
                  }
                >
                  {searchResults.map((s) => (
                    <Option key={s.schemeCode} value={s.schemeCode}>
                      {s.schemeName} ({s.schemeCode})
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            ) : (
              <div className="inv-nav-preview">
                <strong>{editingHolding.schemeName}</strong>
                <div style={{ fontSize: 12, opacity: 0.85 }}>
                  AMFI #{editingHolding.schemeCode}
                  {editingHolding.fundHouse ? ` • ${editingHolding.fundHouse}` : ""}
                </div>
              </div>
            )}

            {navPreview && navPreview.nav > 0 && (
              <div className="inv-nav-preview">
                <strong>Live NAV: {formatCurrency(navPreview.nav, { decimals: true })}</strong>
                <span style={{ marginLeft: 8, opacity: 0.8 }}>
                  as of {navPreview.navDate}
                  {navPreview.fundHouse ? ` • ${navPreview.fundHouse}` : ""}
                </span>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Form.Item
                label="Units Held"
                name="units"
                rules={[{ required: true, message: "Enter units held" }]}
              >
                <InputNumber
                  min={0.0001}
                  step={1}
                  precision={4}
                  size="large"
                  style={{ width: "100%" }}
                  placeholder="e.g., 125.4321"
                />
              </Form.Item>

              <Form.Item
                label={`Total Invested (${currencySymbol})`}
                name="investedAmount"
                extra={preferredCurrency !== "INR" ? `Entered in ${preferredCurrency} • saved in INR` : undefined}
                rules={[{ required: true, message: "Enter invested amount" }]}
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
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
              <Form.Item label={`Monthly SIP (${currencySymbol})`} name="monthlySip">
                <InputNumber
                  min={0}
                  prefix={currencySymbol}
                  size="large"
                  style={{ width: "100%" }}
                  parser={parseCurrencyInput}
                />
              </Form.Item>

              <Form.Item label="SIP Day (1–31)" name="sipDay">
                <InputNumber min={1} max={31} size="large" style={{ width: "100%" }} placeholder="e.g., 10" />
              </Form.Item>

              <Form.Item label="Folio Last 4" name="folioLast4">
                <Input size="large" maxLength={4} placeholder="e.g., 7821" />
              </Form.Item>
            </div>

            <Form.Item label="Notes (Optional)" name="notes" style={{ marginBottom: 0 }}>
              <Input.TextArea rows={2} maxLength={300} placeholder="Optional notes..." />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </Layout>
  );
};

export default InvestmentsTracker;
