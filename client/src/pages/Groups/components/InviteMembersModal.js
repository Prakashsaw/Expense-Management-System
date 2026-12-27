import React, { useState, useEffect } from "react";
import { Modal, Input, Button, Tag, Alert, message } from "antd";
import { UserAddOutlined } from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../../utils/baseURL";
import { getResponseError } from "../../../utils/getResponseError";
import { parseEmailsList, getCurrentUser } from "../utils/groupHelpers";

const InviteMembersModal = ({ open, group, onClose, onAdded }) => {
  const [emailsText, setEmailsText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (open) {
      setEmailsText("");
      setErrorMsg(null);
    }
  }, [open]);

  const parsed = parseEmailsList(emailsText);

  const handleInvite = async () => {
    if (parsed.valid.length === 0) {
      setErrorMsg("Enter at least one valid email address.");
      return;
    }
    const user = getCurrentUser();
    if (!user?.token) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/groups/${group.groupId}/members`,
        { memberEmails: parsed.valid },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.status === "success") {
        if (data.notFound?.length > 0) {
          message.warning(
            `${data.message} Not registered: ${data.notFound.join(", ")}`
          );
        } else {
          message.success(data.message || "Members added!");
        }
        onAdded && onAdded();
        onClose();
      }
    } catch (err) {
      setErrorMsg(getResponseError(err) || "Failed to add members.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <UserAddOutlined style={{ color: "var(--primary-color)" }} />
          Invite Members to {group?.groupName}
        </span>
      }
      open={open}
      onCancel={() => !submitting && onClose()}
      footer={[
        <Button key="cancel" disabled={submitting} onClick={onClose}>
          Cancel
        </Button>,
        <Button
          key="invite"
          type="primary"
          loading={submitting}
          disabled={parsed.valid.length === 0}
          onClick={handleInvite}
        >
          Add {parsed.valid.length > 0 ? `${parsed.valid.length} ` : ""}Member
          {parsed.valid.length === 1 ? "" : "s"}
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

      <p style={{ margin: "0 0 10px", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
        Enter comma- or newline-separated emails of registered ExpensePro users.
        They will receive an email invitation automatically.
      </p>

      <Input.TextArea
        rows={3}
        value={emailsText}
        onChange={(e) => setEmailsText(e.target.value)}
        placeholder="alice@gmail.com, bob@example.com"
        autoFocus
      />

      {(parsed.valid.length > 0 || parsed.invalid.length > 0) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {parsed.valid.map((e) => (
            <Tag key={e} color="blue" style={{ margin: 0 }}>
              {e}
            </Tag>
          ))}
          {parsed.invalid.map((b) => (
            <Tag key={b} color="error" style={{ margin: 0 }}>
              Invalid: {b}
            </Tag>
          ))}
        </div>
      )}
    </Modal>
  );
};

export default InviteMembersModal;
