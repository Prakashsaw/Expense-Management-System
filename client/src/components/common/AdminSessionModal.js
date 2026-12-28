import React, { useState, useEffect, useCallback } from "react";
import { Modal, Button, Alert, message } from "antd";
import {
  ClockCircleOutlined,
  SafetyCertificateOutlined,
  LogoutOutlined,
  CheckCircleOutlined,
  CrownOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import "./AdminSessionModal.css";

const AUTO_LOGOUT_SECONDS = 300; // 5-minute safety window before unattended auto-logout

const formatRemaining = (secs) => {
  const safe = Math.max(0, Number(secs) || 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
};

const AdminSessionModal = ({
  open,
  admin,
  onRefreshed,
  onLogout,
}) => {
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(AUTO_LOGOUT_SECONDS);

  const triggerLogout = useCallback(
    async (reasonMessage) => {
      if (loggingOut) return;
      setLoggingOut(true);
      try {
        await onLogout?.(reasonMessage);
      } finally {
        setLoggingOut(false);
      }
    },
    [loggingOut, onLogout]
  );

  // Reset modal state and start unattended auto-logout countdown whenever modal opens
  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setRefreshing(false);
      setLoggingOut(false);
      setSecondsLeft(AUTO_LOGOUT_SECONDS);
      return;
    }

    setSecondsLeft(AUTO_LOGOUT_SECONDS);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [open]);

  // Trigger auto-logout when countdown reaches 0
  useEffect(() => {
    if (open && secondsLeft === 0 && !refreshing && !loggingOut) {
      triggerLogout("Session closed due to inactivity. Please sign in again.");
    }
  }, [open, secondsLeft, refreshing, loggingOut, triggerLogout]);

  const handleStaySignedIn = async () => {
    setErrorMsg(null);
    let storedAdmin = null;
    try {
      storedAdmin = JSON.parse(localStorage.getItem("admin") || "null");
    } catch {
      storedAdmin = null;
    }

    const refreshToken = storedAdmin?.refreshToken;
    if (!refreshToken) {
      setErrorMsg("No active refresh session found. Please sign in again.");
      setTimeout(() => {
        triggerLogout("Your admin session expired. Please sign in again.");
      }, 900);
      return;
    }

    try {
      setRefreshing(true);
      const { data } = await axios.post(`${BASE_URL}/api/v1/admin/refresh-token`, {
        refreshToken,
      });

      if (data?.status === "success" && data?.token) {
        const merged = {
          ...storedAdmin,
          ...(data.admin || {}),
          token: data.token,
          refreshToken: data.refreshToken || refreshToken,
          accessTokenExpiresIn: data.accessTokenExpiresIn,
          accessTokenExpiresAt: data.accessTokenExpiresAt,
        };
        localStorage.setItem("admin", JSON.stringify(merged));
        message.success("Session extended! You are still signed in.");
        onRefreshed?.(merged);
      } else {
        setErrorMsg(data?.message || "Could not extend your session. Please sign in again.");
      }
    } catch (error) {
      const code = error.response?.data?.code;
      const errText =
        getResponseError(error) ||
        "Your session could not be refreshed. Please sign in again.";
      setErrorMsg(errText);

      if (
        code === "ADMIN_REFRESH_TOKEN_EXPIRED" ||
        code === "ADMIN_REFRESH_TOKEN_INVALID" ||
        code === "ADMIN_REFRESH_TOKEN_REUSED" ||
        code === "ADMIN_ACCOUNT_INACTIVE"
      ) {
        setTimeout(() => {
          triggerLogout(errText);
        }, 1200);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const isSuperAdmin = (admin?.role || "ADMIN") === "SUPER_ADMIN";

  return (
    <Modal
      open={open}
      footer={null}
      closable={false}
      maskClosable={false}
      keyboard={false}
      centered
      width={460}
      className="admin-session-modal"
    >
      <div className="admin-session-card">
        <div className="admin-session-accent-bar" />

        <div className="admin-session-body">
          <div className="admin-session-icon-wrap" aria-hidden="true">
            <div className="admin-session-icon-ring">
              <ClockCircleOutlined />
            </div>
          </div>

          <h3 className="admin-session-title">Your Session Has Expired</h3>
          <p className="admin-session-subtitle">
            For your security, your admin access token has timed out. Would you like
            to stay signed in and continue working, or log out now?
          </p>

          {(admin?.email || admin?.name) && (
            <div className="admin-session-account-chip">
              <div className="admin-session-account-meta">
                <strong>{admin?.name || "Admin Account"}</strong>
                <span>{admin?.email || ""}</span>
              </div>
              <span
                className={`admin-session-role-pill ${
                  isSuperAdmin ? "super" : "standard"
                }`}
              >
                {isSuperAdmin ? <CrownOutlined /> : <SafetyCertificateOutlined />}
                {isSuperAdmin ? "Super Admin" : "Admin"}
              </span>
            </div>
          )}

          {errorMsg && (
            <Alert
              type="error"
              showIcon
              message={errorMsg}
              style={{ marginBottom: 14, textAlign: "left" }}
            />
          )}

          <div className="admin-session-countdown">
            <ClockCircleOutlined />
            <span>
              Auto-logout in <strong>{formatRemaining(secondsLeft)}</strong> for
              security
            </span>
          </div>

          <div className="admin-session-actions">
            <Button
              type="primary"
              size="large"
              icon={<CheckCircleOutlined />}
              loading={refreshing}
              disabled={loggingOut}
              onClick={handleStaySignedIn}
              className="admin-session-stay-btn"
              block
            >
              Yes, Stay Signed In
            </Button>
            <Button
              size="large"
              icon={<LogoutOutlined />}
              loading={loggingOut}
              disabled={refreshing}
              onClick={() => triggerLogout("Logged out from Admin Console.")}
              className="admin-session-logout-btn"
              block
            >
              Log Out
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default AdminSessionModal;
