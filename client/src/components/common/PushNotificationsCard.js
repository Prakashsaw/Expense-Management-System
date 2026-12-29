import React, { useState, useEffect, useCallback } from "react";
import { Alert, Button, Switch, Tag, message } from "antd";
import {
  BellOutlined,
  BellFilled,
  SendOutlined,
  TeamOutlined,
  WalletOutlined,
  CalendarOutlined,
  StopOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import "./PushNotificationsCard.css";

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const detectDeviceLabel = () => {
  const ua = navigator.userAgent || "";
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS/i.test(ua);
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome/i.test(ua)
    ? "Chrome"
    : /Firefox/i.test(ua)
    ? "Firefox"
    : /Safari/i.test(ua)
    ? "Safari"
    : "Browser";
  const os = isAndroid ? "Android" : isIOS ? "iOS" : isWindows ? "Windows" : isMac ? "macOS" : "Device";
  return `${browser} on ${os}`;
};

const getAuthHeaders = () => {
  try {
    const token = JSON.parse(localStorage.getItem("user") || "null")?.token;
    return token ? { Authorization: `Bearer ${token}` } : null;
  } catch {
    return null;
  }
};

const PushNotificationsCard = () => {
  const isSupported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  const isIosNonStandalone =
    typeof window !== "undefined" &&
    /iPhone|iPad|iPod/i.test(navigator.userAgent || "") &&
    !window.matchMedia("(display-mode: standalone)").matches &&
    window.navigator.standalone !== true;

  const [permission, setPermission] = useState(
    isSupported ? Notification.permission : "unsupported"
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [prefs, setPrefs] = useState({
    budgetAlerts: true,
    billReminders: true,
    groupExpenses: true,
  });
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadStatus = useCallback(async () => {
    const headers = getAuthHeaders();
    if (!headers) return;

    try {
      const { data } = await axios.get(`${BASE_URL}/api/v1/push/status`, { headers });
      if (data?.status === "success") {
        setDeviceCount(data.deviceCount || 0);
        if (data.preferences) setPrefs(data.preferences);
      }
    } catch {
      // Silently ignore offline/transient fetch errors
    }

    if (isSupported) {
      setPermission(Notification.permission);
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        setIsSubscribed(Boolean(sub));
      } catch {
        setIsSubscribed(false);
      }
    }
  }, [isSupported]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleEnablePush = async () => {
    if (!isSupported) {
      message.warning("Your browser does not support Web Push notifications.");
      return;
    }

    const headers = getAuthHeaders();
    if (!headers) {
      message.error("Please sign in again to enable notifications.");
      return;
    }

    try {
      setBusy(true);
      const nextPermission = await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== "granted") {
        message.warning("Notification permission was not granted.");
        return;
      }

      // Ensure Service Worker is registered & active (even on localhost dev)
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      }
      await navigator.serviceWorker.ready;

      const { data: keyData } = await axios.get(`${BASE_URL}/api/v1/push/public-key`, {
        headers,
      });
      if (!keyData?.publicKey) {
        throw new Error("Could not fetch server VAPID public key.");
      }

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
        });
      }

      await axios.post(
        `${BASE_URL}/api/v1/push/subscribe`,
        {
          subscription: sub.toJSON(),
          deviceLabel: detectDeviceLabel(),
          preferences: prefs,
        },
        { headers }
      );

      setIsSubscribed(true);
      message.success("Push alerts enabled on this device!");
      await loadStatus();
    } catch (err) {
      message.error(getResponseError(err) || "Failed to enable push notifications.");
    } finally {
      setBusy(false);
    }
  };

  const handleDisablePush = async () => {
    const headers = getAuthHeaders();
    try {
      setBusy(true);
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = sub?.endpoint;

      if (sub) {
        await sub.unsubscribe().catch(() => {});
      }
      if (endpoint && headers) {
        await axios.post(
          `${BASE_URL}/api/v1/push/unsubscribe`,
          { endpoint },
          { headers }
        );
      }
      setIsSubscribed(false);
      message.info("Push alerts disabled on this device.");
      await loadStatus();
    } catch (err) {
      message.error(getResponseError(err) || "Failed to disable push alerts.");
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePref = async (key, checked) => {
    const prev = prefs;
    const next = { ...prefs, [key]: checked };
    setPrefs(next);

    const headers = getAuthHeaders();
    if (!headers) return;

    try {
      setSavingPrefs(true);
      await axios.put(`${BASE_URL}/api/v1/push/preferences`, next, { headers });
      message.success("Notification preference saved.");
    } catch (err) {
      setPrefs(prev);
      message.error(getResponseError(err) || "Failed to update preference.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSendTest = async () => {
    const headers = getAuthHeaders();
    if (!headers) return;
    try {
      setTesting(true);
      const { data } = await axios.post(`${BASE_URL}/api/v1/push/test`, {}, { headers });
      message.success(data?.message || "Test notification sent!");
    } catch (err) {
      message.error(getResponseError(err) || "Failed to send test alert.");
    } finally {
      setTesting(false);
    }
  };

  const renderStatusTag = () => {
    if (!isSupported) return <Tag icon={<StopOutlined />}>Unsupported</Tag>;
    if (permission === "denied") {
      return (
        <Tag color="error" icon={<StopOutlined />}>
          Blocked in Browser
        </Tag>
      );
    }
    if (isSubscribed) {
      return (
        <Tag color="success" icon={<CheckCircleOutlined />}>
          Active ({deviceCount} device{deviceCount === 1 ? "" : "s"})
        </Tag>
      );
    }
    return <Tag color="default">Not Enabled</Tag>;
  };

  return (
    <div className="push-prefs-card">
      <div className="push-prefs-header">
        <div className="push-prefs-title-group">
          <div className="push-prefs-icon">
            {isSubscribed ? <BellFilled /> : <BellOutlined />}
          </div>
          <div>
            <h4>Push Notifications (VAPID)</h4>
            <p>
              Free instant browser &amp; lock-screen alerts — powered directly by your PWA
              with zero third-party trackers.
            </p>
          </div>
        </div>
        {renderStatusTag()}
      </div>

      {isIosNonStandalone && (
        <Alert
          type="info"
          showIcon
          style={{ borderRadius: 10 }}
          message="On iPhone / iPad, tap Share → Add to Home Screen first (iOS 16.4+), then open ExpensePro from your home screen to enable push alerts."
        />
      )}

      {permission === "denied" && (
        <Alert
          type="warning"
          showIcon
          style={{ borderRadius: 10 }}
          message="Notifications are blocked in your browser site settings. Click the lock/tune icon beside the address bar, allow Notifications, then refresh."
        />
      )}

      <div className="push-device-bar">
        <div className="push-device-meta">
          <strong>{isSubscribed ? "This device is subscribed" : "Alerts are off on this device"}</strong>
          <span>
            {isSubscribed
              ? `Detected as ${detectDeviceLabel()} • ${deviceCount} active device${
                  deviceCount === 1 ? "" : "s"
                } on your account`
              : "Enable once per browser/phone to receive real-time alerts."}
          </span>
        </div>

        <div className="push-actions-row">
          {isSubscribed ? (
            <>
              <Button
                icon={<SendOutlined />}
                loading={testing}
                onClick={handleSendTest}
              >
                Send Test Alert
              </Button>
              <Button
                danger
                loading={busy}
                onClick={handleDisablePush}
              >
                Disable
              </Button>
            </>
          ) : (
            <Button
              type="primary"
              icon={<BellOutlined />}
              loading={busy}
              disabled={!isSupported || permission === "denied"}
              onClick={handleEnablePush}
            >
              Enable Push Alerts
            </Button>
          )}
        </div>
      </div>

      <div className="push-toggle-list">
        <div className="push-toggle-row">
          <div className="push-toggle-info">
            <WalletOutlined className="push-row-icon" style={{ color: "#2563eb" }} />
            <div>
              <strong>Budget 80% &amp; Over-Budget Alerts</strong>
              <span>Notifies once when spending crosses your threshold or exceeds 100%.</span>
            </div>
          </div>
          <Switch
            checked={prefs.budgetAlerts}
            disabled={savingPrefs}
            onChange={(checked) => handleTogglePref("budgetAlerts", checked)}
          />
        </div>

        <div className="push-toggle-row">
          <div className="push-toggle-info">
            <CalendarOutlined className="push-row-icon" style={{ color: "#d97706" }} />
            <div>
              <strong>Bill Reminders (7d, Tomorrow &amp; Today)</strong>
              <span>Lock-screen reminders for upcoming unpaid bills alongside email.</span>
            </div>
          </div>
          <Switch
            checked={prefs.billReminders}
            disabled={savingPrefs}
            onChange={(checked) => handleTogglePref("billReminders", checked)}
          />
        </div>

        <div className="push-toggle-row">
          <div className="push-toggle-info">
            <TeamOutlined className="push-row-icon" style={{ color: "#10b981" }} />
            <div>
              <strong>Group Expenses &amp; Settlements</strong>
              <span>Alerts when a friend adds a shared expense or settles up with you.</span>
            </div>
          </div>
          <Switch
            checked={prefs.groupExpenses}
            disabled={savingPrefs}
            onChange={(checked) => handleTogglePref("groupExpenses", checked)}
          />
        </div>
      </div>
    </div>
  );
};

export default PushNotificationsCard;
