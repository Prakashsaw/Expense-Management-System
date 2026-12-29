import React, { useState, useEffect, useMemo } from "react";
import { Modal, Form, Select, InputNumber, Input, Checkbox, Button, Alert, message } from "antd";
import { SwapOutlined } from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../../utils/baseURL";
import { getResponseError } from "../../../utils/getResponseError";
import {
  PAYMENT_METHODS,
  getCurrencySymbol,
  getCurrentUser,
} from "../utils/groupHelpers";
import { useCurrency } from "../../../contexts/CurrencyContext";
import { toInputAmount, fromInputAmount } from "../../../utils/formatters";

const SettleUpModal = ({ open, group, prefill = null, onClose, onSaved }) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const { preferredCurrency, fxRates } = useCurrency();

  const members = useMemo(
    () => (group?.members || []).filter((m) => m.isActive !== false),
    [group]
  );
  const groupCurrency = group?.currency || "INR";
  const convertForUser = groupCurrency === "INR" && preferredCurrency !== "INR";
  const sym = getCurrencySymbol(groupCurrency);

  useEffect(() => {
    if (!open || !group) return;
    setErrorMsg(null);
    if (prefill) {
      form.setFieldsValue({
        fromUserId: prefill.fromUserId,
        toUserId: prefill.toUserId,
        amount: convertForUser
          ? toInputAmount(prefill.amount, preferredCurrency, fxRates)
          : prefill.amount,
        paymentMethod: "UPI",
        notes: "",
        markCompleted: true,
      });
    } else {
      form.setFieldsValue({
        fromUserId: members[0]?.expenseAppUserId,
        toUserId: members[1]?.expenseAppUserId,
        amount: undefined,
        paymentMethod: "UPI",
        notes: "",
        markCompleted: true,
      });
    }
  }, [open, group, prefill, members, form, convertForUser, preferredCurrency, fxRates]);

  const handleSubmit = async (values) => {
    if (values.fromUserId === values.toUserId) {
      setErrorMsg("Payer and recipient must be different members.");
      return;
    }
    const user = getCurrentUser();
    if (!user?.token) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/groups/${group.groupId}/settlements`,
        {
          fromUserId: values.fromUserId,
          toUserId: values.toUserId,
          amount: convertForUser
            ? fromInputAmount(values.amount, preferredCurrency, fxRates)
            : Number(values.amount),
          paymentMethod: values.paymentMethod,
          notes: (values.notes || "").trim(),
          markCompleted: Boolean(values.markCompleted),
        },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message || "Settlement recorded!");
        onSaved && onSaved();
        onClose();
      }
    } catch (err) {
      setErrorMsg(getResponseError(err) || "Failed to record settlement.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <SwapOutlined style={{ color: "var(--secondary-color)" }} />
          Record Settlement
        </span>
      }
      open={open}
      onCancel={() => !submitting && onClose()}
      footer={[
        <Button key="cancel" disabled={submitting} onClick={onClose}>
          Cancel
        </Button>,
        <Button
          key="submit"
          type="primary"
          loading={submitting}
          onClick={() => form.submit()}
        >
          Save Settlement
        </Button>,
      ]}
      width={500}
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
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Form.Item name="fromUserId" label="From (Payer)" rules={[{ required: true }]}>
            <Select size="large">
              {members.map((m) => (
                <Select.Option key={m.expenseAppUserId} value={m.expenseAppUserId}>
                  {m.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="toUserId" label="To (Recipient)" rules={[{ required: true }]}>
            <Select size="large">
              {members.map((m) => (
                <Select.Option key={m.expenseAppUserId} value={m.expenseAppUserId}>
                  {m.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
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
              precision={2}
              prefix={sym.trim()}
              style={{ width: "100%" }}
              size="large"
              placeholder="0.00"
            />
          </Form.Item>

          <Form.Item name="paymentMethod" label="Payment Method">
            <Select size="large">
              {PAYMENT_METHODS.map((pm) => (
                <Select.Option key={pm} value={pm}>
                  {pm}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
        </div>

        <Form.Item name="notes" label="Notes (Optional)">
          <Input.TextArea rows={2} maxLength={500} placeholder="e.g., Paid via GPay / PhonePe" />
        </Form.Item>

        <Form.Item name="markCompleted" valuePropName="checked" style={{ marginBottom: 0 }}>
          <Checkbox>
            <strong>Mark as Completed immediately</strong> (updates group balances right away)
          </Checkbox>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default SettleUpModal;
