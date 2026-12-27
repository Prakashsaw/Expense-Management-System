import React, { useState, useEffect } from "react";
import { Modal, Button, Input, Alert, Checkbox, Spin, message } from "antd";
import {
  SafetyCertificateOutlined,
  CopyOutlined,
  DownloadOutlined,
  KeyOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  MobileOutlined,
} from "@ant-design/icons";
import axios from "axios";
import OTPInput from "../../components/OTPInput";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";

/**
 * Unified Admin 2FA Management Modal:
 * - mode="setup": 2-phase QR/manual key setup -> verify 6-digit code -> display 10 backup codes once
 * - mode="regenerate": re-auth (adminKey + TOTP/backup code) -> display 10 fresh backup codes once
 * - mode="disable": warning + re-auth (adminKey + TOTP/backup code) -> disable TOTP
 */
const AdminTwoFactorModal = ({
  open,
  mode = "setup",
  onClose,
  onSuccess,
  getAdminSession,
  onUnauthorized,
  adminEmail = "",
}) => {
  const [setupLoading, setSetupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Setup state
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [manualKey, setManualKey] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [setupStep, setSetupStep] = useState(1); // 1 = QR+verify, 2 = backup codes

  // Re-auth state (regenerate / disable)
  const [adminKey, setAdminKey] = useState("");
  const [reauthCode, setReauthCode] = useState("");

  // Backup codes shown ONCE
  const [backupCodes, setBackupCodes] = useState([]);
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  const resetAll = () => {
    setErrorMsg(null);
    setQrDataUrl("");
    setManualKey("");
    setSetupCode("");
    setSetupStep(1);
    setAdminKey("");
    setReauthCode("");
    setBackupCodes([]);
    setSavedConfirmed(false);
    setSetupLoading(false);
    setSubmitting(false);
  };

  useEffect(() => {
    if (!open) {
      resetAll();
      return;
    }
    if (mode === "setup") {
      const initSetup = async () => {
        const admin = getAdminSession();
        if (!admin) return onUnauthorized();
        try {
          setSetupLoading(true);
          setErrorMsg(null);
          const { data } = await axios.post(
            `${BASE_URL}/api/v1/admin/2fa/totp/setup`,
            {},
            { headers: { Authorization: `Bearer ${admin.token}` } }
          );
          if (data.status === "success") {
            setQrDataUrl(data.qrDataUrl || "");
            setManualKey(data.manualKey || "");
          } else {
            setErrorMsg(data.message || "Failed to start Authenticator App setup.");
          }
        } catch (err) {
          if (err.response?.status === 401) onUnauthorized();
          else setErrorMsg(getResponseError(err) || "Failed to start setup.");
        } finally {
          setSetupLoading(false);
        }
      };
      initSetup();
    }
  }, [open, mode, getAdminSession, onUnauthorized]);

  const handleCopyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success(`${label} copied!`);
    } catch {
      message.warning("Could not copy automatically. Please copy manually.");
    }
  };

  const handleDownloadCodes = () => {
    const content = [
      "ExpensePro Admin — Backup Recovery Codes",
      `Account: ${adminEmail || "Admin"}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "Keep these single-use recovery codes in a secure place (e.g., password manager).",
      "Each code can only be used once if you lose access to your Authenticator App.",
      "",
      ...backupCodes.map((c, idx) => `${String(idx + 1).padStart(2, "0")}. ${c}`),
      "",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ExpensePro_Admin_Recovery_Codes.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    message.success("Recovery codes downloaded.");
  };

  const handleVerifySetup = async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    if (setupCode.length !== 6) {
      setErrorMsg("Please enter the 6-digit code shown in your Authenticator App.");
      return;
    }
    try {
      setSubmitting(true);
      setErrorMsg(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/2fa/totp/verify-setup`,
        { code: setupCode },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setBackupCodes(data.backupCodes || []);
        setSetupStep(2);
        message.success("Authenticator App verified! Please save your backup codes.");
        if (onSuccess) onSuccess();
      } else {
        setErrorMsg(data.message || "Verification failed.");
      }
    } catch (err) {
      if (err.response?.status === 401) onUnauthorized();
      else setErrorMsg(getResponseError(err) || "Invalid 6-digit code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegenerate = async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    if (!adminKey.trim() || !reauthCode.trim()) {
      setErrorMsg("Enter both your 16-character admin key and current 2FA code.");
      return;
    }
    try {
      setSubmitting(true);
      setErrorMsg(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/2fa/backup-codes/regenerate`,
        { adminKey: adminKey.trim(), code: reauthCode.trim() },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setBackupCodes(data.backupCodes || []);
        setSetupStep(2);
        message.success("Fresh backup codes generated!");
        if (onSuccess) onSuccess();
      } else {
        setErrorMsg(data.message || "Failed to regenerate backup codes.");
      }
    } catch (err) {
      if (err.response?.status === 401) onUnauthorized();
      else setErrorMsg(getResponseError(err) || "Re-authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable = async () => {
    const admin = getAdminSession();
    if (!admin) return onUnauthorized();
    if (!adminKey.trim() || !reauthCode.trim()) {
      setErrorMsg("Enter both your 16-character admin key and current 2FA code.");
      return;
    }
    try {
      setSubmitting(true);
      setErrorMsg(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/2fa/totp/disable`,
        { adminKey: adminKey.trim(), code: reauthCode.trim() },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success("Authenticator App disabled. Logins will use Email OTP.");
        if (onSuccess) onSuccess();
        onClose();
      } else {
        setErrorMsg(data.message || "Failed to disable Authenticator App.");
      }
    } catch (err) {
      if (err.response?.status === 401) onUnauthorized();
      else setErrorMsg(getResponseError(err) || "Re-authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const isShowingCodes = setupStep === 2 && backupCodes.length > 0;

  const title = isShowingCodes
    ? "Save Your Backup Recovery Codes"
    : mode === "setup"
    ? "Set Up Authenticator App (TOTP)"
    : mode === "regenerate"
    ? "Regenerate Backup Recovery Codes"
    : "Disable Authenticator App (TOTP)";

  const formatManualKey = (k) =>
    String(k || "")
      .replace(/(.{4})/g, "$1 ")
      .trim();

  return (
    <Modal
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {mode === "disable" && !isShowingCodes ? (
            <ExclamationCircleOutlined style={{ color: "#ef4444" }} />
          ) : (
            <SafetyCertificateOutlined style={{ color: "var(--primary-color)" }} />
          )}
          {title}
        </span>
      }
      open={open}
      closable={!isShowingCodes || savedConfirmed}
      maskClosable={!isShowingCodes}
      onCancel={() => {
        if (isShowingCodes && !savedConfirmed) {
          message.warning("Please confirm you have saved your backup codes before closing.");
          return;
        }
        onClose();
      }}
      footer={
        isShowingCodes
          ? [
              <Button
                key="done"
                type="primary"
                disabled={!savedConfirmed}
                icon={<CheckCircleOutlined />}
                onClick={onClose}
              >
                Done
              </Button>,
            ]
          : mode === "setup"
          ? [
              <Button key="cancel" disabled={submitting} onClick={onClose}>
                Cancel
              </Button>,
              <Button
                key="verify"
                type="primary"
                loading={submitting}
                disabled={setupLoading || !qrDataUrl || setupCode.length !== 6}
                onClick={handleVerifySetup}
              >
                Verify &amp; Activate TOTP
              </Button>,
            ]
          : mode === "regenerate"
          ? [
              <Button key="cancel" disabled={submitting} onClick={onClose}>
                Cancel
              </Button>,
              <Button
                key="regen"
                type="primary"
                loading={submitting}
                disabled={!adminKey.trim() || !reauthCode.trim()}
                onClick={handleRegenerate}
              >
                Generate New Codes
              </Button>,
            ]
          : [
              <Button key="cancel" disabled={submitting} onClick={onClose}>
                Cancel
              </Button>,
              <Button
                key="disable"
                type="primary"
                danger
                loading={submitting}
                disabled={!adminKey.trim() || !reauthCode.trim()}
                onClick={handleDisable}
              >
                Disable Authenticator App
              </Button>,
            ]
      }
      width={540}
    >
      {errorMsg && (
        <Alert
          type="error"
          showIcon
          message={errorMsg}
          style={{ marginBottom: 14, borderRadius: 10 }}
        />
      )}

      {isShowingCodes ? (
        <div className="tfa-backup-wrap">
          <Alert
            type="warning"
            showIcon
            message="These 10 codes are shown only ONCE"
            description="Store them in your password manager or download the file. Each code works once if you lose access to your Authenticator App."
          />

          <div className="tfa-codes-grid">
            {backupCodes.map((code) => (
              <div key={code} className="tfa-code-pill">
                {code}
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Button
              icon={<CopyOutlined />}
              onClick={() => handleCopyText(backupCodes.join("\n"), "All backup codes")}
            >
              Copy All
            </Button>
            <Button icon={<DownloadOutlined />} onClick={handleDownloadCodes}>
              Download .txt
            </Button>
          </div>

          <Checkbox
            checked={savedConfirmed}
            onChange={(e) => setSavedConfirmed(e.target.checked)}
            style={{ marginTop: 4 }}
          >
            I have saved my 10 backup recovery codes in a safe place.
          </Checkbox>
        </div>
      ) : mode === "setup" ? (
        setupLoading ? (
          <div style={{ textAlign: "center", padding: "36px 0" }}>
            <Spin size="large" tip="Generating encrypted secret & QR code..." />
          </div>
        ) : qrDataUrl ? (
          <div className="tfa-setup-wrap">
            <p className="tfa-setup-desc">
              <MobileOutlined /> Scan this QR code with{" "}
              <strong>Google Authenticator, Microsoft Authenticator, Authy,</strong> or{" "}
              <strong>1Password</strong>. Your secret is encrypted with AES-256-GCM at rest.
            </p>

            <div className="tfa-qr-pad">
              <img src={qrDataUrl} alt="ExpensePro Admin TOTP QR Code" width={200} height={200} />
            </div>

            <div className="tfa-manual-box">
              <span className="tfa-manual-label">Can&rsquo;t scan? Enter setup key manually:</span>
              <div className="tfa-manual-row">
                <code>{formatManualKey(manualKey)}</code>
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={() => handleCopyText(manualKey, "Setup key")}
                >
                  Copy
                </Button>
              </div>
            </div>

            <div style={{ textAlign: "center", marginTop: 6 }}>
              <p className="tfa-manual-label" style={{ marginBottom: 10 }}>
                Enter the 6-digit code shown in your app to verify &amp; activate:
              </p>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <OTPInput otp={setupCode.split("")} onChange={(v) => setSetupCode(v)} />
              </div>
            </div>
          </div>
        ) : null
      ) : (
        <div className="tfa-reauth-wrap">
          {mode === "disable" ? (
            <Alert
              type="warning"
              showIcon
              message="Weakening protection"
              description="Disabling Authenticator App reverts your logins to Email OTP only and invalidates all backup recovery codes."
            />
          ) : (
            <Alert
              type="info"
              showIcon
              message="Re-authentication required"
              description="Generating new backup recovery codes will immediately invalidate all previous codes."
            />
          )}

          <div className="tfa-field">
            <label htmlFor="tfa-admin-key">Current 16-Character Security Admin Key</label>
            <Input.Password
              id="tfa-admin-key"
              prefix={<KeyOutlined />}
              placeholder="16-character admin key"
              maxLength={16}
              size="large"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value.toUpperCase())}
            />
          </div>

          <div className="tfa-field">
            <label htmlFor="tfa-live-code">
              Live 6-Digit Authenticator Code (or Backup Recovery Code)
            </label>
            <Input
              id="tfa-live-code"
              prefix={<SafetyCertificateOutlined />}
              placeholder="123456 or ABCD-EFGH"
              maxLength={12}
              size="large"
              value={reauthCode}
              onChange={(e) => setReauthCode(e.target.value.toUpperCase())}
              style={{ fontFamily: "monospace", letterSpacing: 1.5 }}
            />
          </div>
        </div>
      )}
    </Modal>
  );
};

export default AdminTwoFactorModal;
