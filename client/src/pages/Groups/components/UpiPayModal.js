import React, { useState, useEffect, useCallback } from "react";
import { Modal, Button, Input, Alert, Spin, Tag, message } from "antd";
import {
  QrcodeOutlined,
  CopyOutlined,
  CheckCircleOutlined,
  ArrowRightOutlined,
  MobileOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../../utils/baseURL";
import { getResponseError } from "../../../utils/getResponseError";
import { formatMoney, getCurrentUser } from "../utils/groupHelpers";
import { useCurrency } from "../../../contexts/CurrencyContext";
import { formatCurrency } from "../../../utils/formatters";
import "./UpiPayModal.css";

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

const UpiPayModal = ({ open, group, debt, onClose, onSettled }) => {
  const { preferredCurrency } = useCurrency();
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [qrData, setQrData] = useState(null);
  const [missingUpi, setMissingUpi] = useState(false);
  const [customUpiId, setCustomUpiId] = useState("");
  const [errorMsg, setErrorMsg] = useState(null);

  const fetchQr = useCallback(
    async (overrideUpiId = "") => {
      if (!group?.groupId || !debt?.toUser?.expenseAppUserId) return;
      const user = getCurrentUser();
      if (!user?.token) return;

      try {
        setLoading(true);
        setErrorMsg(null);
        const { data } = await axios.post(
          `${BASE_URL}/api/v1/groups/${group.groupId}/settlements/upi-qr`,
          {
            toUserId: debt.toUser.expenseAppUserId,
            amount: debt.amount,
            note: `ExpensePro ${group.groupName}`,
            ...(overrideUpiId ? { customUpiId: overrideUpiId } : {}),
          },
          { headers: { Authorization: `Bearer ${user.token}` } }
        );

        if (data?.status === "success") {
          setQrData(data);
          setMissingUpi(false);
        } else if (data?.status === "missing_upi") {
          setQrData(null);
          setMissingUpi(true);
        } else {
          setErrorMsg(data?.message || "Could not generate UPI QR.");
        }
      } catch (err) {
        setErrorMsg(getResponseError(err) || "Failed to generate UPI QR code.");
      } finally {
        setLoading(false);
      }
    },
    [group?.groupId, group?.groupName, debt?.toUser?.expenseAppUserId, debt?.amount]
  );

  useEffect(() => {
    if (!open || !debt) {
      setQrData(null);
      setMissingUpi(false);
      setCustomUpiId("");
      setErrorMsg(null);
      return;
    }
    fetchQr();
  }, [open, debt, fetchQr]);

  const handleGenerateCustom = () => {
    const clean = customUpiId.trim().toLowerCase();
    if (!UPI_REGEX.test(clean)) {
      setErrorMsg("Enter a valid UPI ID (e.g. name@okaxis or 9876543210@ybl).");
      return;
    }
    fetchQr(clean);
  };

  const handleCopyUpi = async () => {
    if (!qrData?.payeeUpiId) return;
    try {
      await navigator.clipboard.writeText(qrData.payeeUpiId);
      message.success("UPI ID copied!");
    } catch {
      message.info(`UPI ID: ${qrData.payeeUpiId}`);
    }
  };

  const handleMarkPaid = async () => {
    if (!group?.groupId || !debt) return;
    const user = getCurrentUser();
    if (!user?.token) return;

    try {
      setRecording(true);
      setErrorMsg(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/groups/${group.groupId}/settlements`,
        {
          fromUserId: debt.fromUser.expenseAppUserId,
          toUserId: debt.toUser.expenseAppUserId,
          amount: Number(debt.amount),
          paymentMethod: "UPI",
          notes: qrData?.payeeUpiId
            ? `Paid via UPI QR (${qrData.payeeUpiId})`
            : "Paid via UPI",
          markCompleted: true,
        },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data?.status === "success") {
        message.success("UPI settlement recorded & balances updated!");
        onSettled?.();
        onClose?.();
      }
    } catch (err) {
      setErrorMsg(getResponseError(err) || "Failed to record settlement.");
    } finally {
      setRecording(false);
    }
  };

  const isCustomValid = UPI_REGEX.test(customUpiId.trim());

  return (
    <Modal
      open={open}
      onCancel={() => !recording && onClose?.()}
      footer={null}
      centered
      width={440}
      destroyOnClose
      className="upi-pay-modal"
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <QrcodeOutlined style={{ color: "#10b981" }} />
          Pay via UPI QR
        </span>
      }
    >
      {debt && (
        <div className="upi-pay-body">
          {/* Payment summary header */}
          <div className="upi-pay-summary">
            <div className="upi-pay-flow">
              <strong>{debt.fromUser?.name}</strong>
              <ArrowRightOutlined className="upi-flow-arrow" />
              <strong>{debt.toUser?.name}</strong>
            </div>
            <div className="upi-pay-amount">
              {formatMoney(debt.amount, "INR", { raw: true })}
            </div>
            {preferredCurrency !== "INR" && (
              <span style={{ fontSize: 12, opacity: 0.85, display: "block", marginBottom: 2 }}>
                ≈ {formatCurrency(debt.amount)} ({preferredCurrency}) • UPI always transfers in INR
              </span>
            )}
            <span className="upi-pay-group-label">{group?.groupName}</span>
          </div>

          {errorMsg && (
            <Alert
              type="error"
              showIcon
              message={errorMsg}
              style={{ borderRadius: 10, marginBottom: 14 }}
            />
          )}

          {loading ? (
            <div className="upi-pay-loading">
              <Spin size="large" tip="Generating secure UPI QR..." />
            </div>
          ) : qrData ? (
            <>
              <div className="upi-qr-frame">
                <img
                  src={qrData.qrDataUrl}
                  alt={`UPI QR to pay ${qrData.payeeName}`}
                  className="upi-qr-image"
                />
                <span className="upi-qr-hint">
                  Scan with GPay, PhonePe, Paytm, or BHIM
                </span>
              </div>

              <div className="upi-id-pill">
                <div className="upi-id-meta">
                  <span className="upi-id-label">Recipient UPI ID</span>
                  <strong>{qrData.payeeUpiId}</strong>
                </div>
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={handleCopyUpi}
                >
                  Copy
                </Button>
              </div>

              {qrData.exceedsStandardCap && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ borderRadius: 10, marginBottom: 12 }}
                  message="Amount exceeds standard ₹1,00,000 UPI limit — you may need to split into two transfers."
                />
              )}

              <div className="upi-pay-actions">
                <a href={qrData.upiLink} className="upi-deep-link-btn">
                  <MobileOutlined /> Open in UPI App
                </a>

                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<CheckCircleOutlined />}
                  loading={recording}
                  onClick={handleMarkPaid}
                  className="upi-mark-paid-btn"
                >
                  I Have Paid — Record Settlement
                </Button>
              </div>

              {missingUpi === false && (
                <div className="upi-switch-link">
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setQrData(null);
                      setMissingUpi(true);
                      setCustomUpiId("");
                    }}
                  >
                    Use a different UPI ID
                  </Button>
                </div>
              )}
            </>
          ) : missingUpi ? (
            <div className="upi-missing-box">
              <Tag color="warning" style={{ marginBottom: 8 }}>
                <ThunderboltOutlined /> No Saved UPI ID
              </Tag>
              <p>
                <strong>{debt.toUser?.name}</strong> hasn&rsquo;t added a UPI ID to
                their ExpensePro profile yet. Enter their UPI ID below to generate a
                one-time payment QR:
              </p>
              <Input
                size="large"
                placeholder="e.g. name@okaxis or 9876543210@ybl"
                value={customUpiId}
                onChange={(e) => {
                  setCustomUpiId(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                onPressEnter={() => isCustomValid && handleGenerateCustom()}
              />
              <Button
                type="primary"
                block
                size="large"
                icon={<QrcodeOutlined />}
                disabled={!isCustomValid}
                onClick={handleGenerateCustom}
                style={{ marginTop: 12 }}
              >
                Generate UPI QR Code
              </Button>
              <small className="upi-profile-tip">
                Tip: Members can save their own UPI ID in <strong>My Profile</strong>{" "}
                for instant 1-tap QR codes next time.
              </small>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
};

export default UpiPayModal;
