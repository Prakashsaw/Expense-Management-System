import React, { useState, useEffect } from "react";
import { Modal, Form, Input, Select, Switch, Button, Tag, Alert, message } from "antd";
import { TeamOutlined } from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../../utils/baseURL";
import { getResponseError } from "../../../utils/getResponseError";
import {
  GROUP_TYPES,
  CURRENCY_OPTIONS,
  parseEmailsList,
  getCurrentUser,
} from "../utils/groupHelpers";

const CreateGroupModal = ({ open, onClose, onCreated }) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [inviteText, setInviteText] = useState("");
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (open) {
      form.resetFields();
      form.setFieldsValue({
        groupType: "Friends",
        currency: "INR",
        defaultSplitMethod: "Equal",
        allowMemberAddExpense: true,
        requireApprovalForExpense: false,
      });
      setInviteText("");
      setErrorMsg(null);
    }
  }, [open, form]);

  const parsedEmails = parseEmailsList(inviteText);

  const handleSubmit = async (values) => {
    const user = getCurrentUser();
    if (!user?.token) {
      message.error("Session expired. Please login again.");
      return;
    }
    try {
      setSubmitting(true);
      setErrorMsg(null);

      const { data } = await axios.post(
        `${BASE_URL}/api/v1/groups/create`,
        {
          groupName: values.groupName.trim(),
          description: (values.description || "").trim(),
          groupType: values.groupType,
          currency: values.currency,
          defaultSplitMethod: values.defaultSplitMethod,
          memberEmails: parsedEmails.valid,
          settings: {
            allowMemberAddExpense: values.allowMemberAddExpense,
            requireApprovalForExpense: values.requireApprovalForExpense,
          },
        },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );

      if (data.status === "success") {
        if (data.notFoundMembers?.length > 0) {
          message.warning(
            `Group created! Skipped unregistered email(s): ${data.notFoundMembers.join(", ")}`
          );
        } else {
          message.success(data.message || "Group created!");
        }
        onCreated && onCreated(data.group);
        onClose();
      }
    } catch (err) {
      setErrorMsg(getResponseError(err) || "Failed to create group.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <TeamOutlined style={{ color: "var(--primary-color)" }} />
          Create New Group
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
          Create Group
        </Button>,
      ]}
      width={560}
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
        <Form.Item
          name="groupName"
          label="Group Name"
          rules={[
            { required: true, message: "Please enter a group name." },
            { max: 100, message: "Max 100 characters." },
          ]}
        >
          <Input placeholder="e.g., Goa Trip 2026, Flat 402 Roommates" size="large" />
        </Form.Item>

        <Form.Item name="description" label="Description (Optional)">
          <Input.TextArea
            rows={2}
            maxLength={500}
            showCount
            placeholder="Brief note about what this group tracks..."
          />
        </Form.Item>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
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
                  {c.code}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="defaultSplitMethod" label="Default Split" rules={[{ required: true }]}>
            <Select size="large">
              <Select.Option value="Equal">Equal</Select.Option>
              <Select.Option value="Exact">Exact</Select.Option>
              <Select.Option value="Percentage">Percentage</Select.Option>
              <Select.Option value="Custom">Custom</Select.Option>
            </Select>
          </Form.Item>
        </div>

        <Form.Item
          label="Invite Registered Members (Optional — comma separated emails)"
        >
          <Input.TextArea
            rows={2}
            value={inviteText}
            onChange={(e) => setInviteText(e.target.value)}
            placeholder="friend1@gmail.com, friend2@gmail.com"
          />
          {(parsedEmails.valid.length > 0 || parsedEmails.invalid.length > 0) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {parsedEmails.valid.map((e) => (
                <Tag key={e} color="blue" style={{ margin: 0 }}>
                  {e}
                </Tag>
              ))}
              {parsedEmails.invalid.map((b) => (
                <Tag key={b} color="error" style={{ margin: 0 }}>
                  Invalid: {b}
                </Tag>
              ))}
            </div>
          )}
        </Form.Item>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="grp-setting-row">
            <div>
              <strong>Members can add expenses</strong>
              <span>Allow regular members to log shared expenses.</span>
            </div>
            <Form.Item name="allowMemberAddExpense" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
          <div className="grp-setting-row">
            <div>
              <strong>Require admin approval</strong>
              <span>Expenses added by members stay pending until approved.</span>
            </div>
            <Form.Item name="requireApprovalForExpense" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
        </div>
      </Form>
    </Modal>
  );
};

export default CreateGroupModal;
