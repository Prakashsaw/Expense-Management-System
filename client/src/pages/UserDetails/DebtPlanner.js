import React, { useState, useEffect, useCallback } from "react";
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
  Table,
  Alert,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  TableOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  CalculatorOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from "recharts";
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
import "./DebtPlanner.css";

const { Option } = Select;

const DEBT_TYPE_LABELS = {
  credit_card: "Credit Card",
  personal_loan: "Personal Loan",
  home_loan: "Home Loan",
  car_loan: "Car / Bike Loan",
  education_loan: "Education Loan",
  other: "Other Debt",
};

const EXTRA_PRESETS_INR = [0, 2000, 5000, 10000];

const formatDuration = (months) => {
  if (!months || months <= 0) return "0 mo";
  if (months >= 600) return "50+ yrs";
  const yrs = Math.floor(months / 12);
  const rem = months % 12;
  if (yrs === 0) return `${rem} mo`;
  if (rem === 0) return `${yrs} yr${yrs > 1 ? "s" : ""}`;
  return `${yrs}y ${rem}m`;
};

const DebtPlanner = () => {
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [extraInr, setExtraInr] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);
  const [saving, setSaving] = useState(false);

  const [schedModalOpen, setSchedModalOpen] = useState(false);
  const [schedLoading, setSchedLoading] = useState(false);
  const [schedData, setSchedData] = useState(null);

  const [form] = Form.useForm();
  const { request } = useApiWithMessage();
  const { isDark } = useTheme();
  const { preferredCurrency, fxRates } = useCurrency();
  const currencySymbol = getActiveCurrencySymbol(preferredCurrency);

  const fetchPlan = useCallback(
    async (extraVal = extraInr) => {
      setLoading(true);
      const res = await request(
        {
          url: `/api/v1/debts/plan?extraMonthly=${Math.max(0, Number(extraVal) || 0)}`,
          method: "GET",
          requiresAuth: true,
        },
        { showSuccess: false, showError: true }
      );
      setLoading(false);
      if (res.data?.status === "success") {
        setPlan(res.data);
      }
    },
    [request, extraInr]
  );

  useEffect(() => {
    fetchPlan(extraInr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraInr]);

  const openCreateModal = () => {
    setEditingDebt(null);
    form.resetFields();
    form.setFieldsValue({ type: "personal_loan" });
    setModalOpen(true);
  };

  const openEditModal = (debt) => {
    setEditingDebt(debt);
    form.setFieldsValue({
      name: debt.name,
      type: debt.type,
      balance: toInputAmount(debt.balance, preferredCurrency, fxRates),
      interestRateAnnual: debt.interestRateAnnual,
      minimumPayment: toInputAmount(debt.minimumPayment, preferredCurrency, fxRates),
      dueDay: debt.dueDay || undefined,
      notes: debt.notes || "",
    });
    setModalOpen(true);
  };

  const handleSaveDebt = async (values) => {
    setSaving(true);
    try {
      const payload = {
        name: values.name,
        type: values.type,
        balance: fromInputAmount(values.balance, preferredCurrency, fxRates),
        interestRateAnnual: Number(values.interestRateAnnual),
        minimumPayment: fromInputAmount(values.minimumPayment, preferredCurrency, fxRates),
        dueDay: values.dueDay || null,
        notes: values.notes || "",
      };
      const isEdit = Boolean(editingDebt);
      const res = await request(
        {
          url: isEdit ? `/api/v1/debts/${editingDebt.debtId}` : "/api/v1/debts/create",
          method: isEdit ? "PUT" : "POST",
          data: payload,
          requiresAuth: true,
        },
        {
          successMessage: isEdit ? "Debt updated!" : "Debt / EMI added!",
          showError: true,
        }
      );
      if (!res.error) {
        setModalOpen(false);
        setEditingDebt(null);
        form.resetFields();
        fetchPlan(extraInr);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDebt = async (debtId) => {
    const res = await request(
      { url: `/api/v1/debts/${debtId}`, method: "DELETE", requiresAuth: true },
      { successMessage: "Debt deleted.", showError: true }
    );
    if (!res.error) fetchPlan(extraInr);
  };

  const openScheduleModal = async (debt) => {
    setSchedModalOpen(true);
    setSchedLoading(true);
    setSchedData(null);
    const res = await request(
      {
        url: `/api/v1/debts/${debt.debtId}/schedule?extraMonthly=${Math.max(0, Number(extraInr) || 0)}`,
        method: "GET",
        requiresAuth: true,
      },
      { showSuccess: false, showError: true }
    );
    setSchedLoading(false);
    if (res.data?.status === "success") {
      setSchedData(res.data);
    }
  };

  const debts = plan?.debts || [];
  const summary = plan?.summary || {};
  const avalanche = plan?.avalanche || {};
  const snowball = plan?.snowball || {};
  const comparisonChart = plan?.comparisonChart || [];
  const axisColor = isDark ? "#cbd5e1" : "#475569";
  const gridColor = isDark ? "rgba(148, 163, 184, 0.14)" : "#e2e8f0";

  const schedColumns = [
    { title: "Month", dataIndex: "month", key: "month", width: 70 },
    {
      title: `Payment (${currencySymbol})`,
      dataIndex: "payment",
      render: (v) => formatCurrency(v),
    },
    {
      title: "Principal",
      dataIndex: "principal",
      render: (v) => <span style={{ color: "#10b981", fontWeight: 600 }}>{formatCurrency(v)}</span>,
    },
    {
      title: "Interest",
      dataIndex: "interest",
      render: (v) => <span style={{ color: "#ef4444" }}>{formatCurrency(v)}</span>,
    },
    {
      title: "Balance Left",
      dataIndex: "remainingBalance",
      render: (v) => <strong>{formatCurrency(v)}</strong>,
    },
  ];

  return (
    <Layout>
      <div className="debt-page">
        <div className="debt-hero">
          <div>
            <h2>Debt, EMI &amp; Loan Payoff Planner</h2>
            <p>
              Compare <strong>Avalanche</strong> (highest interest first — saves the most money) vs{" "}
              <strong>Snowball</strong> (smallest balance first — fastest wins) with live extra-payment
              simulations &amp; amortization schedules.
            </p>
          </div>
          <Button type="primary" size="large" icon={<PlusOutlined />} onClick={openCreateModal}>
            Add Debt / EMI
          </Button>
        </div>

        {loading && !plan ? (
          <div style={{ textAlign: "center", padding: "64px 0" }}>
            <Spin size="large" />
          </div>
        ) : (
          <>
            {/* KPI Row */}
            <div className="debt-kpi-grid">
              <div className="debt-kpi-card">
                <span className="debt-kpi-label">Total Outstanding Debt</span>
                <span className="debt-kpi-val">{formatCurrency(summary.totalBalance || 0)}</span>
                <span className="debt-kpi-sub">{summary.debtCount || 0} active loan/card(s)</span>
              </div>
              <div className="debt-kpi-card">
                <span className="debt-kpi-label">Monthly Minimum EMIs</span>
                <span className="debt-kpi-val">
                  {formatCurrency(summary.totalMinimumPayment || 0)}
                </span>
                <span className="debt-kpi-sub">
                  {extraInr > 0
                    ? `+ ${formatCurrency(extraInr)} extra / month`
                    : "Base required payments"}
                </span>
              </div>
              <div className="debt-kpi-card">
                <span className="debt-kpi-label">Weighted Avg APR</span>
                <span className="debt-kpi-val">{(summary.weightedApr || 0).toFixed(2)}%</span>
                <span className="debt-kpi-sub">Across all tracked balances</span>
              </div>
              <div className="debt-kpi-card highlight">
                <span className="debt-kpi-label">Interest Saved (Extra Pay)</span>
                <span className="debt-kpi-val">
                  {formatCurrency(summary.interestSavedByAvalanche || 0)}
                </span>
                <span className="debt-kpi-sub">
                  {summary.monthsSavedByAvalanche > 0
                    ? `Debt-free ${formatDuration(summary.monthsSavedByAvalanche)} sooner`
                    : "Try adding an extra monthly payment"}
                </span>
              </div>
            </div>

            {debts.length === 0 ? (
              <div className="debt-panel">
                <Empty
                  description="No loans, EMIs, or credit card balances added yet!"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                >
                  <Button type="primary" icon={<CalculatorOutlined />} onClick={openCreateModal}>
                    Add Your First Loan / Debt
                  </Button>
                </Empty>
              </div>
            ) : (
              <>
                {/* Strategy Simulator */}
                <div className="debt-panel">
                  <div className="debt-panel-head">
                    <h3>Snowball vs. Avalanche Simulator</h3>
                    <Tag color="success" icon={<ThunderboltOutlined />} style={{ margin: 0 }}>
                      Best Interest Savings: Avalanche
                    </Tag>
                  </div>

                  <div className="debt-extra-bar">
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Extra Monthly Payment ({currencySymbol}):
                    </span>
                    <InputNumber
                      min={0}
                      value={toInputAmount(extraInr, preferredCurrency, fxRates)}
                      prefix={currencySymbol}
                      style={{ width: 150 }}
                      onChange={(val) =>
                        setExtraInr(fromInputAmount(val || 0, preferredCurrency, fxRates))
                      }
                      parser={parseCurrencyInput}
                    />
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {EXTRA_PRESETS_INR.map((amt) => (
                        <Button
                          key={amt}
                          size="small"
                          type={Math.abs(extraInr - amt) < 1 ? "primary" : "default"}
                          onClick={() => setExtraInr(amt)}
                        >
                          +{formatCurrency(amt)}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="debt-strat-grid">
                    <div className="debt-strat-card recommended">
                      <div className="debt-strat-top">
                        <h4>Avalanche (Highest APR First)</h4>
                        <Tag color="success" icon={<CheckCircleOutlined />} style={{ margin: 0 }}>
                          Lowest Interest
                        </Tag>
                      </div>
                      <div className="debt-strat-stats">
                        <div>
                          <span>Debt-Free In</span>
                          <strong>{formatDuration(avalanche.months)}</strong>
                        </div>
                        <div>
                          <span>Total Interest</span>
                          <strong>{formatCurrency(avalanche.totalInterest || 0)}</strong>
                        </div>
                      </div>
                      <div className="debt-order-chips">
                        {(avalanche.payoffOrder || []).map((p, idx) => (
                          <Tag key={p.debtId} style={{ margin: 0 }}>
                            {idx + 1}. {p.name} ({formatDuration(p.month)})
                          </Tag>
                        ))}
                      </div>
                    </div>

                    <div className="debt-strat-card">
                      <div className="debt-strat-top">
                        <h4>Snowball (Smallest Balance First)</h4>
                        <Tag color="blue" style={{ margin: 0 }}>
                          Quickest Wins
                        </Tag>
                      </div>
                      <div className="debt-strat-stats">
                        <div>
                          <span>Debt-Free In</span>
                          <strong>{formatDuration(snowball.months)}</strong>
                        </div>
                        <div>
                          <span>Total Interest</span>
                          <strong>{formatCurrency(snowball.totalInterest || 0)}</strong>
                        </div>
                      </div>
                      <div className="debt-order-chips">
                        {(snowball.payoffOrder || []).map((p, idx) => (
                          <Tag key={p.debtId} style={{ margin: 0 }}>
                            {idx + 1}. {p.name} ({formatDuration(p.month)})
                          </Tag>
                        ))}
                      </div>
                    </div>
                  </div>

                  {comparisonChart.length > 1 && (
                    <ResponsiveContainer width="100%" height={260}>
                      <LineChart
                        data={comparisonChart}
                        margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                        <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} />
                        <YAxis
                          tick={{ fill: axisColor, fontSize: 11 }}
                          tickFormatter={(v) => formatCompactCurrency(v)}
                        />
                        <RechartsTooltip
                          formatter={(val) => formatCurrency(val)}
                          labelStyle={{
                            color: isDark ? "#f8fafc" : "#0f172a",
                            fontWeight: 700,
                            marginBottom: 4,
                          }}
                          contentStyle={{
                            background: isDark ? "#1e293b" : "#ffffff",
                            borderColor: isDark ? "#475569" : "#e2e8f0",
                            borderRadius: 10,
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Line
                          type="monotone"
                          dataKey="Avalanche"
                          stroke="#10b981"
                          strokeWidth={2.5}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="Snowball"
                          stroke="#3b82f6"
                          strokeWidth={2.5}
                          strokeDasharray="6 4"
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>

                {/* Tracked Debts Grid */}
                <div>
                  <h3 className="debt-section-heading">
                    Tracked Debts &amp; EMIs ({debts.length})
                  </h3>
                  <div className="debt-cards-grid">
                    {debts.map((d) => (
                      <div key={d.debtId} className="debt-card">
                        <div className="debt-card-top">
                          <div>
                            <h4>{d.name}</h4>
                            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                              {DEBT_TYPE_LABELS[d.type] || d.type}
                              {d.dueDay ? ` • Due Day ${d.dueDay}` : ""}
                            </span>
                          </div>
                          <Tag color="red" style={{ margin: 0 }}>
                            {d.interestRateAnnual}% APR
                          </Tag>
                        </div>

                        <div className="debt-card-bal">{formatCurrency(d.balance)}</div>

                        {d.negativeAmortization && (
                          <Alert
                            type="warning"
                            showIcon
                            icon={<WarningOutlined />}
                            style={{ borderRadius: 8, padding: "6px 10px", fontSize: 12 }}
                            message="Payment is below monthly interest — increase EMI to pay down principal."
                          />
                        )}

                        <div className="debt-card-meta-grid">
                          <div>
                            <span>Monthly EMI</span>
                            <strong>{formatCurrency(d.minimumPayment)}</strong>
                          </div>
                          <div>
                            <span>Est. Payoff</span>
                            <strong>{formatDuration(d.estimatedMonths)}</strong>
                          </div>
                          <div>
                            <span>Est. Interest</span>
                            <strong>{formatCurrency(d.estimatedTotalInterest)}</strong>
                          </div>
                        </div>

                        <div className="debt-card-actions">
                          <Button
                            size="small"
                            icon={<TableOutlined />}
                            onClick={() => openScheduleModal(d)}
                          >
                            Schedule
                          </Button>
                          <Button
                            size="small"
                            type="text"
                            icon={<EditOutlined />}
                            onClick={() => openEditModal(d)}
                          >
                            Edit
                          </Button>
                          <Popconfirm
                            title="Delete this debt?"
                            okText="Delete"
                            okButtonProps={{ danger: true }}
                            onConfirm={() => handleDeleteDebt(d.debtId)}
                          >
                            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                          </Popconfirm>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* Add / Edit Debt Modal */}
        <Modal
          title={editingDebt ? "Edit Debt / EMI" : "Add Debt / EMI"}
          open={modalOpen}
          style={{ top: 24 }}
          onCancel={() => {
            setModalOpen(false);
            setEditingDebt(null);
            form.resetFields();
          }}
          destroyOnClose
          width={520}
          footer={[
            <Button key="cancel" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>,
            <Button key="save" type="primary" loading={saving} onClick={() => form.submit()}>
              {editingDebt ? "Save Changes" : "Add Debt"}
            </Button>,
          ]}
        >
          <Form form={form} layout="vertical" onFinish={handleSaveDebt}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Form.Item
                label="Name"
                name="name"
                rules={[{ required: true, message: "Enter debt name" }]}
              >
                <Input size="large" placeholder="e.g., HDFC Car Loan, Credit Card" />
              </Form.Item>
              <Form.Item label="Type" name="type" rules={[{ required: true }]}>
                <Select size="large">
                  {Object.entries(DEBT_TYPE_LABELS).map(([val, label]) => (
                    <Option key={val} value={val}>
                      {label}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Form.Item
                label={`Outstanding Balance (${currencySymbol})`}
                name="balance"
                extra={preferredCurrency !== "INR" ? `Entered in ${preferredCurrency} • saved in INR` : undefined}
                rules={[{ required: true, message: "Enter balance" }]}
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
              <Form.Item
                label="Annual Interest Rate (%)"
                name="interestRateAnnual"
                rules={[{ required: true, message: "Enter APR %" }]}
              >
                <InputNumber min={0} max={100} step={0.1} size="large" style={{ width: "100%" }} placeholder="e.g., 10.5" />
              </Form.Item>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Form.Item
                label={`Monthly EMI / Min Pay (${currencySymbol})`}
                name="minimumPayment"
                rules={[{ required: true, message: "Enter monthly payment" }]}
              >
                <InputNumber
                  min={1}
                  prefix={currencySymbol}
                  size="large"
                  style={{ width: "100%" }}
                  formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                  parser={parseCurrencyInput}
                />
              </Form.Item>
              <Form.Item label="Due Day (1–31, Optional)" name="dueDay">
                <InputNumber min={1} max={31} size="large" style={{ width: "100%" }} placeholder="e.g., 5" />
              </Form.Item>
            </div>

            <Form.Item label="Notes (Optional)" name="notes" style={{ marginBottom: 0 }}>
              <Input.TextArea rows={2} maxLength={300} placeholder="Optional lender details..." />
            </Form.Item>
          </Form>
        </Modal>

        {/* Amortization Schedule Modal */}
        <Modal
          title={
            schedData?.debt
              ? `Amortization Schedule — ${schedData.debt.name}`
              : "Amortization Schedule"
          }
          open={schedModalOpen}
          style={{ top: 24 }}
          onCancel={() => setSchedModalOpen(false)}
          footer={[
            <Button key="close" onClick={() => setSchedModalOpen(false)}>
              Close
            </Button>,
          ]}
          width={680}
        >
          {schedLoading ? (
            <div style={{ textAlign: "center", padding: "32px 0" }}>
              <Spin />
            </div>
          ) : schedData?.negativeAmortization ? (
            <Alert
              type="warning"
              showIcon
              message="Monthly payment is less than or equal to monthly interest accrual — increase EMI or add an extra monthly payment above."
            />
          ) : schedData ? (
            <>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14, fontSize: 13 }}>
                <span>
                  Payoff: <strong>{formatDuration(schedData.months)}</strong>
                </span>
                <span>
                  Total Interest: <strong>{formatCurrency(schedData.totalInterest)}</strong>
                </span>
                <span>
                  Total Paid: <strong>{formatCurrency(schedData.totalPaid)}</strong>
                </span>
              </div>
              <Table
                columns={schedColumns}
                dataSource={schedData.schedule || []}
                rowKey="month"
                size="small"
                scroll={{ x: "max-content" }}
                pagination={{ pageSize: 12 }}
              />
            </>
          ) : null}
        </Modal>
      </div>
    </Layout>
  );
};

export default DebtPlanner;
