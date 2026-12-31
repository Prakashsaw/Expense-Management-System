import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Checkbox,
  Button,
  Alert,
  Segmented,
  message,
} from "antd";
import {
  DollarOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  ScanOutlined,
  DownOutlined,
} from "@ant-design/icons";
import axios from "axios";
import moment from "moment";
import { BASE_URL } from "../../../utils/baseURL";
import { getResponseError } from "../../../utils/getResponseError";
import ReceiptScannerBar from "../../../components/common/ReceiptScannerBar";
import "../../../components/common/AiAssistSwitcher.css";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  getCurrencySymbol,
  getCurrentUser,
} from "../utils/groupHelpers";
import { useCurrency } from "../../../contexts/CurrencyContext";
import {
  formatCurrency,
  toInputAmount,
  fromInputAmount,
} from "../../../utils/formatters";

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const AddEditExpenseModal = ({
  open,
  group,
  editingExpense = null,
  onClose,
  onSaved,
}) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const { preferredCurrency, fxRates } = useCurrency();

  const members = useMemo(
    () => (group?.members || []).filter((m) => m.isActive !== false),
    [group]
  );
  const currency = group?.currency || "INR";
  const convertForUser = currency === "INR" && preferredCurrency !== "INR";
  const sym = getCurrencySymbol(currency);
  const formatDisplayVal = useCallback(
    (val) => {
      if (currency === "INR") {
        return formatCurrency(val, {
          raw: true,
          currency: convertForUser ? preferredCurrency : "INR",
          decimals: convertForUser,
        });
      }
      return formatCurrency(val, {
        raw: true,
        currency,
        decimals: (Number(val) || 0) % 1 !== 0,
      });
    },
    [currency, convertForUser, preferredCurrency]
  );

  const [amount, setAmount] = useState(0);
  const [splitMethod, setSplitMethod] = useState("Equal");
  const [selectedIds, setSelectedIds] = useState([]);
  const [customValues, setCustomValues] = useState({}); // userId -> number (amount or percentage)

  useEffect(() => {
    if (!open || !group) return;
    setErrorMsg(null);
    setScannerOpen(false);
    const user = getCurrentUser();
    const myId = user?.expenseAppUserId || user?.user?.expenseAppUserId;
    const allIds = members.map((m) => m.expenseAppUserId);

    if (editingExpense) {
      const existingIds = (editingExpense.splits || []).map((s) => s.expenseAppUserId);
      const method = editingExpense.splitMethod || "Equal";
      const map = {};
      for (const s of editingExpense.splits || []) {
        map[s.expenseAppUserId] =
          method === "Percentage"
            ? s.percentage
            : convertForUser
            ? toInputAmount(s.amount, preferredCurrency, fxRates)
            : s.amount;
      }
      const displayAmt = convertForUser
        ? toInputAmount(editingExpense.amount, preferredCurrency, fxRates)
        : Number(editingExpense.amount) || 0;
      setAmount(displayAmt);
      setSplitMethod(method);
      setSelectedIds(existingIds.length > 0 ? existingIds : allIds);
      setCustomValues(map);
      form.setFieldsValue({
        expenseName: editingExpense.expenseName,
        amount: displayAmt,
        category: editingExpense.category,
        date: editingExpense.date ? moment(editingExpense.date) : moment(),
        paidBy: editingExpense.paidBy?.expenseAppUserId || allIds[0],
        description: editingExpense.description || "",
      });
    } else {
      const defaultMethod = group.defaultSplitMethod || "Equal";
      const defaultPayer = allIds.includes(myId) ? myId : allIds[0];
      setAmount(0);
      setSplitMethod(defaultMethod);
      setSelectedIds(allIds);
      const equalPct = allIds.length ? round2(100 / allIds.length) : 0;
      const map = {};
      allIds.forEach((id) => {
        map[id] = defaultMethod === "Percentage" ? equalPct : 0;
      });
      setCustomValues(map);
      form.setFieldsValue({
        expenseName: "",
        amount: undefined,
        category: DEFAULT_EXPENSE_CATEGORIES[0],
        date: moment(),
        paidBy: defaultPayer,
        description: "",
      });
    }
  }, [open, group, editingExpense, members, form, convertForUser, preferredCurrency, fxRates]);

  // Compute live split preview & balance status
  const preview = useMemo(() => {
    const total = round2(amount);
    const activeTargets = members.filter((m) =>
      selectedIds.includes(m.expenseAppUserId)
    );
    if (activeTargets.length === 0) {
      return { rows: [], balanced: false, diffText: "Select at least 1 member" };
    }

    if (splitMethod === "Equal") {
      const count = activeTargets.length;
      const base = Math.floor((total / count) * 100) / 100;
      const rem = round2(total - base * count);
      const rows = activeTargets.map((m, idx) => ({
        expenseAppUserId: m.expenseAppUserId,
        name: m.name,
        email: m.email,
        amount: total > 0 ? round2(idx === count - 1 ? base + rem : base) : 0,
        percentage: round2(100 / count),
      }));
      return {
        rows,
        balanced: total > 0,
        diffText: total > 0 ? `Equal split across ${count} member${count === 1 ? "" : "s"}` : "Enter an amount",
      };
    }

    if (splitMethod === "Percentage") {
      const totalPct = round2(
        activeTargets.reduce(
          (acc, m) => acc + (Number(customValues[m.expenseAppUserId]) || 0),
          0
        )
      );
      const diffPct = round2(100 - totalPct);
      let running = 0;
      const rows = activeTargets.map((m, idx) => {
        const pct = Number(customValues[m.expenseAppUserId]) || 0;
        const amt =
          idx === activeTargets.length - 1
            ? round2(total - running)
            : round2((total * pct) / 100);
        running = round2(running + amt);
        return {
          expenseAppUserId: m.expenseAppUserId,
          name: m.name,
          email: m.email,
          percentage: pct,
          amount: Math.max(0, amt),
        };
      });
      const balanced = total > 0 && Math.abs(diffPct) <= 0.1;
      return {
        rows,
        balanced,
        diffText:
          Math.abs(diffPct) <= 0.1
            ? "100% assigned — Balanced"
            : diffPct > 0
            ? `${diffPct.toFixed(1)}% remaining`
            : `${Math.abs(diffPct).toFixed(1)}% over 100%`,
      };
    }

    // Exact / Custom
    const totalEntered = round2(
      activeTargets.reduce(
        (acc, m) => acc + (Number(customValues[m.expenseAppUserId]) || 0),
        0
      )
    );
    const diff = round2(total - totalEntered);
    const rows = activeTargets.map((m) => {
      const amt = round2(Number(customValues[m.expenseAppUserId]) || 0);
      return {
        expenseAppUserId: m.expenseAppUserId,
        name: m.name,
        email: m.email,
        amount: amt,
        percentage: total > 0 ? round2((amt / total) * 100) : 0,
      };
    });
    const balanced = total > 0 && Math.abs(diff) <= 0.01;
    return {
      rows,
      balanced,
      diffText:
        Math.abs(diff) <= 0.01 && total > 0
          ? "Balanced exactly"
          : diff > 0
          ? `${formatDisplayVal(diff)} remaining to assign`
          : `${formatDisplayVal(Math.abs(diff))} over total`,
    };
  }, [amount, splitMethod, selectedIds, customValues, members, formatDisplayVal]);

  const toggleMember = (userId) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleAutoDistribute = () => {
    const activeTargets = members.filter((m) =>
      selectedIds.includes(m.expenseAppUserId)
    );
    if (!activeTargets.length) return;
    const map = { ...customValues };
    if (splitMethod === "Percentage") {
      const base = Math.floor((100 / activeTargets.length) * 100) / 100;
      const rem = round2(100 - base * activeTargets.length);
      activeTargets.forEach((m, i) => {
        map[m.expenseAppUserId] =
          i === activeTargets.length - 1 ? round2(base + rem) : base;
      });
    } else {
      const total = round2(amount);
      const base = Math.floor((total / activeTargets.length) * 100) / 100;
      const rem = round2(total - base * activeTargets.length);
      activeTargets.forEach((m, i) => {
        map[m.expenseAppUserId] =
          i === activeTargets.length - 1 ? round2(base + rem) : base;
      });
    }
    setCustomValues(map);
  };

  const handleSubmit = async (values) => {
    if (!preview.balanced) {
      setErrorMsg(`Please balance the splits first (${preview.diffText}).`);
      return;
    }

    const user = getCurrentUser();
    if (!user?.token) return;
    const payer = members.find((m) => m.expenseAppUserId === values.paidBy);
    if (!payer) {
      setErrorMsg("Please select who paid.");
      return;
    }

    const storedTotal = convertForUser
      ? fromInputAmount(values.amount, preferredCurrency, fxRates)
      : round2(values.amount);

    const mappedSplits = preview.rows.map((r) => ({
      expenseAppUserId: r.expenseAppUserId,
      name: r.name,
      email: r.email,
      amount: convertForUser
        ? fromInputAmount(r.amount, preferredCurrency, fxRates)
        : r.amount,
      percentage: r.percentage,
    }));

    // Reconcile any 0.01 FX rounding residue onto the last split so backend sum invariant passes
    if (convertForUser && mappedSplits.length > 0) {
      const sumOthers = mappedSplits
        .slice(0, -1)
        .reduce((acc, s) => acc + Number(s.amount || 0), 0);
      mappedSplits[mappedSplits.length - 1].amount = round2(storedTotal - sumOthers);
    }

    const payload = {
      expenseName: values.expenseName.trim(),
      description: (values.description || "").trim(),
      amount: storedTotal,
      category: values.category,
      date: values.date ? values.date.toISOString() : new Date().toISOString(),
      splitMethod,
      paidBy: {
        expenseAppUserId: payer.expenseAppUserId,
        name: payer.name,
        email: payer.email,
      },
      splits: mappedSplits,
    };

    try {
      setSubmitting(true);
      setErrorMsg(null);
      const url = editingExpense
        ? `${BASE_URL}/api/v1/groups/expenses/${editingExpense.expenseId}`
        : `${BASE_URL}/api/v1/groups/${group.groupId}/expenses`;
      const { data } = editingExpense
        ? await axios.put(url, payload, { headers: { Authorization: `Bearer ${user.token}` } })
        : await axios.post(url, payload, { headers: { Authorization: `Bearer ${user.token}` } });

      if (data.status === "success") {
        message.success(data.message || (editingExpense ? "Expense updated!" : "Expense added!"));
        onSaved && onSaved();
        onClose();
      }
    } catch (err) {
      setErrorMsg(getResponseError(err) || "Failed to save expense.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <DollarOutlined style={{ color: "var(--primary-color)" }} />
          {editingExpense ? "Edit Group Expense" : "Add Group Expense"}
        </span>
      }
      open={open}
      onCancel={() => !submitting && onClose()}
      footer={[
        <Button key="cancel" disabled={submitting} onClick={onClose}>
          Cancel
        </Button>,
        <Button
          key="save"
          type="primary"
          loading={submitting}
          disabled={!preview.balanced}
          onClick={() => form.submit()}
        >
          {editingExpense ? "Save Changes" : "Add Expense"}
        </Button>,
      ]}
      width={620}
      destroyOnClose
    >
      {errorMsg && (
        <Alert
          type="error"
          showIcon
          message={errorMsg}
          style={{ marginBottom: 14, borderRadius: 10 }}
        />
      )}

      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        {!editingExpense && (
          <div className="ai-assist-wrap">
            <div className="ai-assist-bar single">
              <button
                type="button"
                className={`ai-assist-trigger receipt ${scannerOpen ? "active" : ""}`}
                onClick={() => setScannerOpen((v) => !v)}
                aria-expanded={scannerOpen}
              >
                <span className="ai-assist-left">
                  <span className="ai-assist-icon">
                    <ScanOutlined />
                  </span>
                  <span className="ai-assist-copy">
                    <span className="ai-assist-label">AI Receipt Scanner &amp; Item Split</span>
                    <span className="ai-assist-sub">
                      Snap or upload a bill to auto-fill &amp; split dishes with tax
                    </span>
                  </span>
                </span>
                <DownOutlined className="ai-assist-chevron" />
              </button>
            </div>

            {scannerOpen && (
              <div className="ai-assist-panel">
                <ReceiptScannerBar
                  categories={DEFAULT_EXPENSE_CATEGORIES}
                  members={members}
                  isOpen={open && scannerOpen}
                  onApplyDraft={(draft) => {
                    if (!draft) return;
                    const nextAmt =
                      draft.total != null
                        ? convertForUser && draft.currency === "INR"
                          ? toInputAmount(draft.total, preferredCurrency, fxRates)
                          : draft.total
                        : undefined;
                    if (nextAmt != null) setAmount(nextAmt);
                    form.setFieldsValue({
                      expenseName: draft.merchant || "Scanned Receipt",
                      ...(nextAmt != null ? { amount: nextAmt } : {}),
                      date: draft.date ? moment(draft.date, "YYYY-MM-DD") : moment(),
                      description: draft.description || "",
                      ...(DEFAULT_EXPENSE_CATEGORIES.includes(draft.category)
                        ? { category: draft.category }
                        : {}),
                    });
                  }}
                  onApplyItemSplits={({ draft, splitMap, selectedIds: ids }) => {
                    const targetAmt =
                      draft?.total != null
                        ? convertForUser && draft.currency === "INR"
                          ? toInputAmount(draft.total, preferredCurrency, fxRates)
                          : draft.total
                        : amount;
                    const convertedMap = {};
                    Object.keys(splitMap || {}).forEach((uid) => {
                      convertedMap[uid] =
                        convertForUser && draft?.currency === "INR"
                          ? toInputAmount(splitMap[uid], preferredCurrency, fxRates)
                          : splitMap[uid];
                    });
                    setSplitMethod("Exact");
                    setSelectedIds(ids);
                    setCustomValues(convertedMap);
                    if (targetAmt != null) {
                      setAmount(targetAmt);
                      form.setFieldsValue({ amount: targetAmt });
                    }
                  }}
                />
              </div>
            )}
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 1fr)", gap: 12 }}>
          <Form.Item
            name="expenseName"
            label="Expense Title"
            rules={[{ required: true, message: "Enter an expense title." }]}
          >
            <Input placeholder="e.g., Dinner at Beach Cafe, Uber" size="large" />
          </Form.Item>

          <Form.Item
            name="amount"
            label={`Amount (${sym.trim()})`}
            extra={
              convertForUser
                ? `Entered in ${preferredCurrency} • saved to INR group ledger`
                : undefined
            }
            rules={[{ required: true, message: "Enter amount." }]}
          >
            <InputNumber
              min={0.01}
              step={convertForUser ? 1 : 10}
              precision={2}
              prefix={sym.trim()}
              style={{ width: "100%" }}
              size="large"
              placeholder="0.00"
              onChange={(val) => setAmount(Number(val) || 0)}
            />
          </Form.Item>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          <Form.Item name="category" label="Category" rules={[{ required: true }]}>
            <Select size="large" showSearch>
              {DEFAULT_EXPENSE_CATEGORIES.map((c) => (
                <Select.Option key={c} value={c}>
                  {c}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="paidBy" label="Paid By" rules={[{ required: true }]}>
            <Select size="large">
              {members.map((m) => (
                <Select.Option key={m.expenseAppUserId} value={m.expenseAppUserId}>
                  {m.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="date" label="Date" rules={[{ required: true }]}>
            <DatePicker style={{ width: "100%" }} size="large" format="DD MMM YYYY" />
          </Form.Item>
        </div>

        {/* Live Split Calculator */}
        <div className="grp-split-box" style={{ marginBottom: 16 }}>
          <div className="grp-split-header">
            <span>Split Between</span>
            <Segmented
              size="small"
              value={splitMethod}
              options={["Equal", "Exact", "Percentage", "Custom"]}
              onChange={(val) => {
                setSplitMethod(val);
                if (val === "Percentage" || val === "Exact" || val === "Custom") {
                  const targets = members.filter((m) =>
                    selectedIds.includes(m.expenseAppUserId)
                  );
                  if (targets.length) {
                    const map = { ...customValues };
                    if (val === "Percentage") {
                      const base = Math.floor((100 / targets.length) * 100) / 100;
                      const rem = round2(100 - base * targets.length);
                      targets.forEach((m, i) => {
                        map[m.expenseAppUserId] =
                          i === targets.length - 1 ? round2(base + rem) : base;
                      });
                    } else if (amount > 0) {
                      const base = Math.floor((amount / targets.length) * 100) / 100;
                      const rem = round2(amount - base * targets.length);
                      targets.forEach((m, i) => {
                        map[m.expenseAppUserId] =
                          i === targets.length - 1 ? round2(base + rem) : base;
                      });
                    }
                    setCustomValues(map);
                  }
                }
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {members.map((m) => {
              const checked = selectedIds.includes(m.expenseAppUserId);
              const rowPreview = preview.rows.find(
                (r) => r.expenseAppUserId === m.expenseAppUserId
              );
              return (
                <div key={m.expenseAppUserId} className="grp-split-row">
                  <Checkbox
                    checked={checked}
                    onChange={() => toggleMember(m.expenseAppUserId)}
                  >
                    <strong style={{ color: "var(--text-primary)" }}>{m.name}</strong>
                  </Checkbox>

                  {checked && splitMethod === "Equal" && (
                    <strong style={{ fontVariantNumeric: "tabular-nums", color: "var(--text-primary)" }}>
                      {formatDisplayVal(rowPreview?.amount || 0)}
                    </strong>
                  )}

                  {checked && splitMethod === "Percentage" && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <InputNumber
                        size="small"
                        min={0}
                        max={100}
                        precision={2}
                        value={customValues[m.expenseAppUserId] ?? 0}
                        onChange={(v) =>
                          setCustomValues((prev) => ({
                            ...prev,
                            [m.expenseAppUserId]: Number(v) || 0,
                          }))
                        }
                        style={{ width: 88 }}
                        addonAfter="%"
                      />
                      <span style={{ fontSize: 12, color: "var(--text-secondary)", minWidth: 64, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                        {formatDisplayVal(rowPreview?.amount || 0)}
                      </span>
                    </div>
                  )}

                  {checked && (splitMethod === "Exact" || splitMethod === "Custom") && (
                    <InputNumber
                      size="small"
                      min={0}
                      precision={2}
                      value={customValues[m.expenseAppUserId] ?? 0}
                      onChange={(v) =>
                        setCustomValues((prev) => ({
                          ...prev,
                          [m.expenseAppUserId]: Number(v) || 0,
                        }))
                      }
                      style={{ width: 120 }}
                      placeholder="0.00"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className={`grp-split-summary ${preview.balanced ? "ok" : "err"}`}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {preview.balanced ? <CheckCircleOutlined /> : <ExclamationCircleOutlined />}
              {preview.diffText}
            </span>
            {splitMethod !== "Equal" && selectedIds.length > 0 && (
              <Button type="link" size="small" style={{ padding: 0, height: "auto" }} onClick={handleAutoDistribute}>
                Split evenly
              </Button>
            )}
          </div>
        </div>

        <Form.Item name="description" label="Notes (Optional)">
          <Input.TextArea rows={2} maxLength={1000} placeholder="Add receipt note or details..." />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default AddEditExpenseModal;
