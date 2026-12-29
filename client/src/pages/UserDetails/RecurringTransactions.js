import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Switch,
  Tag,
  Empty,
  Spin,
  Popconfirm,
  Tooltip,
  message,
} from "antd";
import {
  PlusOutlined,
  SyncOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  StepForwardOutlined,
  UndoOutlined,
  ThunderboltOutlined,
  EditOutlined,
  DeleteOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  WalletOutlined,
  CalendarOutlined,
  SearchOutlined,
  CheckCircleOutlined,
  StopOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import moment from "moment";
import Layout from "../../components/Layout/Layout";
import { useApiWithMessage } from "../../hooks/useApi";
import { useCurrency } from "../../contexts/CurrencyContext";
import { getIconComponent } from "../../utils/categoryIcons";
import {
  formatCurrency,
  getActiveCurrencySymbol,
  toInputAmount,
  fromInputAmount,
} from "../../utils/formatters";
import "./RecurringTransactions.css";
import "../TransactionFormModal.css";

const { Option } = Select;

const FREQUENCIES = [
  "Daily",
  "Weekly",
  "Bi-weekly",
  "Monthly",
  "Quarterly",
  "Yearly",
];

const STARTER_PRESETS = [
  { title: "Monthly Salary", amount: 50000, type: "Income", category: "Income in Salary", frequency: "Monthly" },
  { title: "House Rent", amount: 15000, type: "Expense", category: "Expense in Bills", frequency: "Monthly" },
  { title: "Netflix", amount: 649, type: "Expense", category: "Expense in Bills", frequency: "Monthly" },
  { title: "SIP Investment", amount: 5000, type: "Expense", category: "Expense in Bills", frequency: "Monthly" },
  { title: "Internet / Wi-Fi", amount: 799, type: "Expense", category: "Expense in Bills", frequency: "Monthly" },
  { title: "Gym Membership", amount: 1200, type: "Expense", category: "Expense in Medical", frequency: "Monthly" },
];

const getRelativeDueLabel = (dateValue, isPaused, completed) => {
  if (completed) return { text: "Completed", tone: "neutral" };
  if (isPaused) return { text: "Paused", tone: "warning" };
  const today = moment().startOf("day");
  const due = moment(dateValue).startOf("day");
  const diff = due.diff(today, "days");
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, tone: "danger" };
  if (diff === 0) return { text: "Due Today", tone: "warning" };
  if (diff === 1) return { text: "Tomorrow", tone: "info" };
  if (diff <= 7) return { text: `In ${diff} days`, tone: "info" };
  return { text: `In ${diff} days`, tone: "neutral" };
};

const RecurringTransactions = () => {
  const [rules, setRules] = useState([]);
  const [summary, setSummary] = useState({
    totalRules: 0,
    activeCount: 0,
    pausedCount: 0,
    completedCount: 0,
    monthlyIncome: 0,
    monthlyExpense: 0,
    netMonthly: 0,
    totalPostedRuns: 0,
    upcomingNext30Days: 0,
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [filterMode, setFilterMode] = useState("ALL"); // ALL | ACTIVE | PAUSED | EXPENSE | INCOME
  const [searchText, setSearchText] = useState("");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [formType, setFormType] = useState("Expense");
  const [allCategories, setAllCategories] = useState([]);
  const [categoryMap, setCategoryMap] = useState({});
  const [form] = Form.useForm();
  const { request } = useApiWithMessage();
  const { preferredCurrency, fxRates } = useCurrency();
  const currencySymbol = getActiveCurrencySymbol(preferredCurrency);
  const initialMountRef = useRef(false);

  const fetchRules = useCallback(
    async ({ announceAutoPost = false, silentWhenUpToDate = false } = {}) => {
      setLoading(true);
      const res = await request(
        { url: "/api/v1/recurring/all", method: "GET", requiresAuth: true },
        { showSuccess: false, showError: true }
      );
      setLoading(false);
      if (res.data?.status === "success") {
        setRules(res.data.rules || []);
        if (res.data.summary) setSummary(res.data.summary);
        if (announceAutoPost && res.data.autoPostedCount > 0) {
          message.success(
            `Auto-posted ${res.data.autoPostedCount} due recurring transaction${
              res.data.autoPostedCount > 1 ? "s" : ""
            }!`
          );
        } else if (announceAutoPost && !silentWhenUpToDate) {
          message.info("All recurring schedules are already up to date.");
        }
      }
    },
    [request]
  );

  const fetchCategories = useCallback(async () => {
    const res = await request(
      { url: "/api/v1/categories/all", method: "GET", requiresAuth: true },
      { showSuccess: false, showError: false }
    );
    if (res.data?.categories) {
      const { default: defaultCats = [], custom: customCats = [], all = [] } =
        res.data.categories;
      const map = {};
      defaultCats.forEach((c) => {
        map[c.name] = { icon: "FolderOutlined", color: "#2563eb", type: c.type };
      });
      customCats.forEach((c) => {
        map[c.name] = {
          icon: c.icon || "FolderOutlined",
          color: c.color || "#2563eb",
          type: c.type,
        };
      });
      setCategoryMap(map);
      setAllCategories(all.length ? all : [...defaultCats, ...customCats]);
    }
  }, [request]);

  useEffect(() => {
    if (initialMountRef.current) return;
    initialMountRef.current = true;
    fetchRules({ announceAutoPost: true, silentWhenUpToDate: true });
    fetchCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const availableCategories = useMemo(() => {
    const filtered = allCategories.filter(
      (c) => !c.type || c.type.toLowerCase() === formType.toLowerCase()
    );
    return filtered.length ? filtered : allCategories;
  }, [allCategories, formType]);

  const filteredRules = useMemo(() => {
    return rules.filter((r) => {
      if (filterMode === "ACTIVE" && (r.isPaused || r.completed)) return false;
      if (filterMode === "PAUSED" && !r.isPaused) return false;
      if (filterMode === "EXPENSE" && r.type !== "Expense") return false;
      if (filterMode === "INCOME" && r.type !== "Income") return false;

      if (!searchText.trim()) return true;
      const q = searchText.trim().toLowerCase();
      return [r.title, r.category, r.frequency, r.refrence, r.description].some((f) =>
        String(f || "").toLowerCase().includes(q)
      );
    });
  }, [rules, filterMode, searchText]);

  const openCreateModal = () => {
    setEditingRule(null);
    setFormType("Expense");
    form.resetFields();
    form.setFieldsValue({
      type: "Expense",
      frequency: "Monthly",
      startDate: moment(),
      postIfDue: true,
    });
    setModalVisible(true);
  };

  const openEditModal = (rule) => {
    setEditingRule(rule);
    setFormType(rule.type || "Expense");
    form.resetFields();
    form.setFieldsValue({
      title: rule.title,
      type: rule.type,
      amount: toInputAmount(rule.amount, preferredCurrency, fxRates),
      category: rule.category,
      frequency: rule.frequency,
      nextRunDate: rule.nextRunDate ? moment(rule.nextRunDate) : moment(),
      endDate: rule.endDate ? moment(rule.endDate) : null,
      refrence: rule.refrence || "",
      description: rule.description || "",
    });
    setModalVisible(true);
  };

  const applyPreset = (preset) => {
    setFormType(preset.type);
    const matchingCat = allCategories.find(
      (c) => c.name?.toLowerCase() === preset.category.toLowerCase()
    );
    const fallbackCat = allCategories.find(
      (c) => c.type?.toLowerCase() === preset.type.toLowerCase()
    );
    form.setFieldsValue({
      title: preset.title,
      type: preset.type,
      amount: toInputAmount(preset.amount, preferredCurrency, fxRates),
      category: matchingCat?.name || fallbackCat?.name || preset.category,
      frequency: preset.frequency,
    });
  };

  const handleSubmit = async (values) => {
    setSubmitting(true);
    try {
      const payload = {
        title: values.title,
        type: values.type,
        amount: fromInputAmount(values.amount, preferredCurrency, fxRates),
        category: values.category,
        frequency: values.frequency,
        refrence: values.refrence || "",
        description: values.description || "",
        endDate: values.endDate ? values.endDate.format("YYYY-MM-DD") : null,
      };

      if (editingRule) {
        payload.nextRunDate = values.nextRunDate
          ? values.nextRunDate.format("YYYY-MM-DD")
          : undefined;
        const res = await request(
          {
            url: `/api/v1/recurring/${editingRule.recurringId}`,
            method: "PUT",
            data: payload,
            requiresAuth: true,
          },
          { successMessage: "Recurring rule updated!", showError: true }
        );
        if (!res.error) {
          setModalVisible(false);
          setEditingRule(null);
          form.resetFields();
          fetchRules();
        }
      } else {
        payload.startDate = values.startDate
          ? values.startDate.format("YYYY-MM-DD")
          : moment().format("YYYY-MM-DD");
        payload.postIfDue = values.postIfDue !== false;

        const res = await request(
          {
            url: "/api/v1/recurring/create",
            method: "POST",
            data: payload,
            requiresAuth: true,
          },
          { showSuccess: false, showError: true }
        );
        if (!res.error) {
          message.success(res.data?.message || "Recurring rule created!");
          setModalVisible(false);
          form.resetFields();
          fetchRules();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (ruleId, action) => {
    setBusyId(`${ruleId}:${action}`);
    try {
      let config;
      if (action === "pause") {
        config = { url: `/api/v1/recurring/${ruleId}/toggle-pause`, method: "PATCH", requiresAuth: true };
      } else if (action === "skip") {
        config = { url: `/api/v1/recurring/${ruleId}/skip-next`, method: "PATCH", requiresAuth: true };
      } else if (action === "run") {
        config = { url: `/api/v1/recurring/${ruleId}/run-now`, method: "POST", requiresAuth: true };
      } else if (action === "delete") {
        config = { url: `/api/v1/recurring/${ruleId}`, method: "DELETE", requiresAuth: true };
      }

      const res = await request(config, { showSuccess: false, showError: true });
      if (!res.error) {
        message.success(res.data?.message || "Updated successfully!");
        fetchRules();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Layout>
      <div className="recurring-page">
        {/* Header */}
        <div className="recurring-header-card">
          <div className="recurring-header-copy">
            <h1 className="recurring-title">Recurring &amp; Subscriptions</h1>
            <p className="recurring-subtitle">
              Automate rent, salary, SIPs, EMIs, and subscriptions — posted cleanly on schedule with zero duplicates.
            </p>
          </div>
          <div className="recurring-header-actions">
            <Button
              icon={<SyncOutlined spin={loading} />}
              onClick={() => fetchRules({ announceAutoPost: true })}
              className="recurring-secondary-btn"
            >
              Sync Due
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={openCreateModal}
              className="recurring-primary-btn"
            >
              Add Recurring
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="recurring-kpi-grid">
          <div className="recurring-kpi-card">
            <div className="recurring-kpi-top">
              <span className="recurring-kpi-label">Monthly Outflow</span>
              <span className="recurring-kpi-chip rose"><ArrowDownOutlined /></span>
            </div>
            <div className="recurring-kpi-val negative">
              {formatCurrency(summary.monthlyExpense)}
            </div>
            <span className="recurring-kpi-meta">Estimated per month</span>
          </div>

          <div className="recurring-kpi-card">
            <div className="recurring-kpi-top">
              <span className="recurring-kpi-label">Monthly Inflow</span>
              <span className="recurring-kpi-chip emerald"><ArrowUpOutlined /></span>
            </div>
            <div className="recurring-kpi-val positive">
              {formatCurrency(summary.monthlyIncome)}
            </div>
            <span className="recurring-kpi-meta">Salary &amp; regular income</span>
          </div>

          <div className="recurring-kpi-card">
            <div className="recurring-kpi-top">
              <span className="recurring-kpi-label">Net Recurring</span>
              <span className="recurring-kpi-chip blue"><WalletOutlined /></span>
            </div>
            <div
              className={`recurring-kpi-val ${
                summary.netMonthly >= 0 ? "positive" : "negative"
              }`}
            >
              {summary.netMonthly >= 0 ? "+" : "-"}
              {formatCurrency(Math.abs(summary.netMonthly))}
            </div>
            <span className="recurring-kpi-meta">Inflow minus outflow</span>
          </div>

          <div className="recurring-kpi-card">
            <div className="recurring-kpi-top">
              <span className="recurring-kpi-label">Active Schedules</span>
              <span className="recurring-kpi-chip slate"><ClockCircleOutlined /></span>
            </div>
            <div className="recurring-kpi-val">{summary.activeCount}</div>
            <span className="recurring-kpi-meta">
              {summary.pausedCount} paused &bull; {summary.totalPostedRuns} posted
            </span>
          </div>
        </div>

        {/* Toolbar */}
        <div className="recurring-toolbar">
          <div className="recurring-chips">
            {[
              { key: "ALL", label: `All (${rules.length})` },
              { key: "ACTIVE", label: "Active" },
              { key: "PAUSED", label: "Paused" },
              { key: "EXPENSE", label: "Expenses" },
              { key: "INCOME", label: "Income" },
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                className={`recurring-chip ${filterMode === chip.key ? "active" : ""}`}
                onClick={() => setFilterMode(chip.key)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <Input
            placeholder="Search recurring rules..."
            allowClear
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="recurring-search"
          />
        </div>

        {/* Rules Grid */}
        {loading ? (
          <div className="recurring-loader">
            <Spin size="large" />
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="recurring-empty-card">
            <Empty
              description={
                rules.length === 0
                  ? "No recurring schedules yet. Automate your first rent, salary, SIP, or subscription!"
                  : "No schedules match the current filter."
              }
            >
              {rules.length === 0 && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={openCreateModal}
                  className="recurring-primary-btn"
                >
                  Create First Schedule
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <div className="recurring-grid">
            {filteredRules.map((rule) => {
              const catInfo = categoryMap[rule.category];
              const IconComp = getIconComponent(catInfo?.icon);
              const catColor = catInfo?.color || (rule.type === "Income" ? "#10b981" : "#2563eb");
              const due = getRelativeDueLabel(rule.nextRunDate, rule.isPaused, rule.completed);
              const isBusy = Boolean(busyId && busyId.startsWith(`${rule.recurringId}:`));

              return (
                <article
                  key={rule.recurringId}
                  className={`recurring-card ${rule.isPaused ? "paused" : ""} ${
                    rule.type === "Income" ? "income" : "expense"
                  }`}
                >
                  <div className="recurring-card-top">
                    <div className="recurring-card-id">
                      <div
                        className="recurring-cat-icon"
                        style={{
                          background: `${catColor}1a`,
                          color: catColor,
                        }}
                      >
                        <IconComp />
                      </div>
                      <div className="recurring-card-titles">
                        <h3>{rule.title}</h3>
                        <span className="recurring-card-cat">{rule.category}</span>
                      </div>
                    </div>

                    <div
                      className={`recurring-amount ${
                        rule.type === "Income" ? "positive" : "negative"
                      }`}
                    >
                      {rule.type === "Income" ? "+" : "-"}
                      {formatCurrency(rule.amount)}
                    </div>
                  </div>

                  <div className="recurring-tag-row">
                    <Tag color={rule.type === "Income" ? "success" : "error"} style={{ margin: 0 }}>
                      {rule.type}
                    </Tag>
                    <Tag color="blue" icon={<SyncOutlined />} style={{ margin: 0 }}>
                      {rule.frequency}
                    </Tag>
                    <Tag
                      color={
                        due.tone === "danger"
                          ? "error"
                          : due.tone === "warning"
                          ? "warning"
                          : due.tone === "info"
                          ? "processing"
                          : "default"
                      }
                      icon={
                        rule.completed ? (
                          <CheckCircleOutlined />
                        ) : rule.isPaused ? (
                          <StopOutlined />
                        ) : (
                          <CalendarOutlined />
                        )
                      }
                      style={{ margin: 0 }}
                    >
                      {due.text}
                    </Tag>
                    {rule.skipNextCycle && !rule.completed && (
                      <Tag color="purple" style={{ margin: 0 }}>
                        Next Cycle Skipped
                      </Tag>
                    )}
                  </div>

                  <div className="recurring-meta-grid">
                    <div>
                      <span className="recurring-meta-label">Next Run</span>
                      <strong>
                        {rule.completed
                          ? "Finished"
                          : moment.utc(rule.nextRunDate).format("DD MMM YYYY")}
                      </strong>
                    </div>
                    <div>
                      <span className="recurring-meta-label">Last Posted</span>
                      <strong>
                        {rule.lastRunDate
                          ? moment.utc(rule.lastRunDate).format("DD MMM YYYY")
                          : "Not yet"}
                      </strong>
                    </div>
                    <div>
                      <span className="recurring-meta-label">Posted Count</span>
                      <strong>{rule.runCount || 0}×</strong>
                    </div>
                    <div>
                      <span className="recurring-meta-label">End Date</span>
                      <strong>
                        {rule.endDate
                          ? moment.utc(rule.endDate).format("DD MMM YYYY")
                          : "No end"}
                      </strong>
                    </div>
                  </div>

                  <div className="recurring-card-actions">
                    <Tooltip title="Post this transaction today without changing schedule">
                      <Button
                        size="small"
                        icon={<ThunderboltOutlined />}
                        loading={busyId === `${rule.recurringId}:run`}
                        disabled={isBusy}
                        onClick={() => handleAction(rule.recurringId, "run")}
                        className="recurring-act-btn primary"
                      >
                        Run Now
                      </Button>
                    </Tooltip>

                    {!rule.completed && (
                      <Button
                        size="small"
                        icon={rule.skipNextCycle ? <UndoOutlined /> : <StepForwardOutlined />}
                        loading={busyId === `${rule.recurringId}:skip`}
                        disabled={isBusy}
                        onClick={() => handleAction(rule.recurringId, "skip")}
                        className="recurring-act-btn"
                      >
                        {rule.skipNextCycle ? "Undo Skip" : "Skip Next"}
                      </Button>
                    )}

                    {!rule.completed && (
                      <Button
                        size="small"
                        icon={rule.isPaused ? <PlayCircleOutlined /> : <PauseCircleOutlined />}
                        loading={busyId === `${rule.recurringId}:pause`}
                        disabled={isBusy}
                        onClick={() => handleAction(rule.recurringId, "pause")}
                        className="recurring-act-btn"
                      >
                        {rule.isPaused ? "Resume" : "Pause"}
                      </Button>
                    )}

                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      disabled={isBusy}
                      onClick={() => openEditModal(rule)}
                      className="recurring-act-btn icon-only"
                      aria-label="Edit recurring rule"
                    />

                    <Popconfirm
                      title="Delete this recurring schedule?"
                      description="Already-posted transactions remain safely in your ledger."
                      onConfirm={() => handleAction(rule.recurringId, "delete")}
                      okText="Delete"
                      okButtonProps={{ danger: true }}
                    >
                      <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        loading={busyId === `${rule.recurringId}:delete`}
                        disabled={isBusy}
                        className="recurring-act-btn icon-only"
                        aria-label="Delete recurring rule"
                      />
                    </Popconfirm>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Create / Edit Modal (Nordic Trust theme matching Add Transaction / Group / Goal) */}
        <Modal
          title={
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <SyncOutlined style={{ color: "var(--primary-color)" }} />
              {editingRule ? "Edit Recurring Schedule" : "Add Recurring Schedule"}
            </span>
          }
          open={modalVisible}
          onCancel={() => {
            if (submitting) return;
            setModalVisible(false);
            setEditingRule(null);
            form.resetFields();
          }}
          footer={null}
          width={600}
          destroyOnClose
          className="transaction-form-modal"
        >
          {!editingRule && (
            <div className="recurring-presets">
              <span className="recurring-presets-label">Quick Presets:</span>
              <div className="recurring-presets-list">
                {STARTER_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    className="recurring-preset-pill"
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <Form
            form={form}
            layout="vertical"
            onFinish={handleSubmit}
            onValuesChange={(changed) => {
              if (changed.type) {
                setFormType(changed.type);
                form.setFieldsValue({ category: undefined });
              }
            }}
          >
            <div className="tx-form-grid">
              <Form.Item
                label="Title"
                name="title"
                rules={[
                  { required: true, message: "Please enter a schedule title" },
                  { max: 100, message: "Max 100 characters" },
                ]}
              >
                <Input placeholder="e.g., House Rent, Netflix, SIP, Salary" size="large" />
              </Form.Item>

              <Form.Item
                label="Type"
                name="type"
                rules={[{ required: true, message: "Select type" }]}
              >
                <Select size="large">
                  <Option value="Expense">Expense</Option>
                  <Option value="Income">Income</Option>
                </Select>
              </Form.Item>

              <Form.Item
                label={`Amount (${currencySymbol})`}
                name="amount"
                extra={
                  preferredCurrency !== "INR"
                    ? `Entered in ${preferredCurrency} • saved to INR ledger`
                    : undefined
                }
                rules={[
                  { required: true, message: "Enter amount" },
                  {
                    validator: (_, val) =>
                      Number(val) > 0
                        ? Promise.resolve()
                        : Promise.reject(new Error("Amount must be greater than 0")),
                  },
                ]}
              >
                <InputNumber
                  min={0.01}
                  step={preferredCurrency === "INR" ? 100 : 1}
                  prefix={currencySymbol}
                  style={{ width: "100%" }}
                  size="large"
                  placeholder="0.00"
                />
              </Form.Item>

              <Form.Item
                label="Frequency"
                name="frequency"
                rules={[{ required: true, message: "Select frequency" }]}
              >
                <Select size="large">
                  {FREQUENCIES.map((f) => (
                    <Option key={f} value={f}>
                      {f}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            <Form.Item
              label="Category"
              name="category"
              rules={[{ required: true, message: "Please select a category" }]}
            >
              <Select
                size="large"
                showSearch
                optionFilterProp="children"
                placeholder="Choose category"
              >
                {availableCategories.map((c) => (
                  <Option key={c.name} value={c.name}>
                    {c.name}
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <div className="tx-form-grid">
              {editingRule ? (
                <Form.Item
                  label="Next Run Date"
                  name="nextRunDate"
                  rules={[{ required: true, message: "Select next run date" }]}
                >
                  <DatePicker style={{ width: "100%" }} size="large" format="YYYY-MM-DD" />
                </Form.Item>
              ) : (
                <Form.Item
                  label="Start Date"
                  name="startDate"
                  rules={[{ required: true, message: "Select start date" }]}
                >
                  <DatePicker style={{ width: "100%" }} size="large" format="YYYY-MM-DD" />
                </Form.Item>
              )}

              <Form.Item label="End Date (Optional)" name="endDate">
                <DatePicker
                  style={{ width: "100%" }}
                  size="large"
                  format="YYYY-MM-DD"
                  placeholder="Ongoing (no end)"
                />
              </Form.Item>
            </div>

            <Form.Item label="Reference (Optional)" name="refrence">
              <Input placeholder="e.g., Auto-debit HDFC / UPI Mandate" size="large" maxLength={120} />
            </Form.Item>

            <Form.Item label="Notes (Optional)" name="description">
              <Input.TextArea rows={2} maxLength={300} placeholder="Optional note attached to posted entries" />
            </Form.Item>

            {!editingRule && (
              <Form.Item
                label="Post immediately if start date is today or earlier"
                name="postIfDue"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            )}

            <div className="tx-form-footer">
              <Button
                onClick={() => {
                  setModalVisible(false);
                  setEditingRule(null);
                  form.resetFields();
                }}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={submitting}
                icon={<PlusOutlined />}
                className="recurring-primary-btn"
              >
                {editingRule ? "Save Changes" : "Create Schedule"}
              </Button>
            </div>
          </Form>
        </Modal>
      </div>
    </Layout>
  );
};

export default RecurringTransactions;
