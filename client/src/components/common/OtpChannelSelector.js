import React, { useEffect, useState } from "react";
import axios from "axios";
import { WhatsAppOutlined, MobileOutlined } from "@ant-design/icons";
import { BASE_URL } from "../../utils/baseURL";
import "./OtpChannelSelector.css";

const DEFAULT_CONFIG = {
  provider: "sms",
  enabledChannels: ["sms"],
  defaultChannel: "sms",
  cooldownSeconds: 60,
  expiryMinutes: 10,
  loading: true,
};

let cachedConfig = null;
let pendingRequest = null;

/**
 * Fetches public, secret-free phone OTP channel capabilities from the backend once per session.
 */
export const usePhoneOtpConfig = () => {
  const [config, setConfig] = useState(cachedConfig || DEFAULT_CONFIG);

  useEffect(() => {
    let mounted = true;
    if (cachedConfig) {
      setConfig(cachedConfig);
      return undefined;
    }

    if (!pendingRequest) {
      pendingRequest = axios
        .get(`${BASE_URL}/api/v1/users/phone-otp-config`, { timeout: 6000 })
        .then((res) => {
          const data = res.data || {};
          const enabled = Array.isArray(data.enabledChannels) && data.enabledChannels.length > 0
            ? data.enabledChannels
            : ["sms"];
          const resolved = {
            provider: data.provider || enabled[0],
            enabledChannels: enabled,
            defaultChannel:
              data.defaultChannel && enabled.includes(data.defaultChannel)
                ? data.defaultChannel
                : enabled[0],
            cooldownSeconds: Number(data.cooldownSeconds) || 60,
            expiryMinutes: Number(data.expiryMinutes) || 10,
            loading: false,
          };
          cachedConfig = resolved;
          return resolved;
        })
        .catch(() => {
          const fallback = { ...DEFAULT_CONFIG, loading: false };
          return fallback;
        })
        .finally(() => {
          pendingRequest = null;
        });
    }

    pendingRequest.then((resolved) => {
      if (mounted) setConfig(resolved);
    });

    return () => {
      mounted = false;
    };
  }, []);

  return config;
};

const OtpChannelSelector = ({
  value,
  onChange,
  config,
  isIndian = true,
  style,
}) => {
  const enabledChannels = config?.enabledChannels || ["sms"];
  const hasWhatsApp = enabledChannels.includes("whatsapp");
  const hasSms = enabledChannels.includes("sms");
  const showToggle = hasWhatsApp && hasSms;

  const activeChannel =
    !isIndian && hasWhatsApp
      ? "whatsapp"
      : enabledChannels.includes(value)
      ? value
      : config?.defaultChannel || enabledChannels[0] || "sms";

  // Keep parent synced if international number requires WhatsApp or config loaded
  useEffect(() => {
    if (onChange && activeChannel !== value) {
      onChange(activeChannel);
    }
  }, [activeChannel, value, onChange]);

  if (!showToggle) {
    const isWa = activeChannel === "whatsapp";
    return (
      <div className="otp-channel-single-badge" style={style}>
        <span className={`otp-channel-dot ${isWa ? "is-whatsapp" : "is-sms"}`}>
          {isWa ? <WhatsAppOutlined /> : <MobileOutlined />}
        </span>
        <span>
          OTP will be sent via <strong>{isWa ? "WhatsApp" : "SMS"}</strong>
          {isWa ? " (instant delivery)" : " (India +91)"}
        </span>
      </div>
    );
  }

  return (
    <div className="otp-channel-selector" style={style}>
      <div className="otp-channel-label">Receive OTP via</div>
      <div className="otp-channel-grid" role="radiogroup" aria-label="OTP delivery channel">
        <button
          type="button"
          role="radio"
          aria-checked={activeChannel === "whatsapp"}
          className={`otp-channel-option otp-channel-whatsapp ${
            activeChannel === "whatsapp" ? "is-selected" : ""
          }`}
          onClick={() => onChange && onChange("whatsapp")}
        >
          <span className="otp-channel-icon">
            <WhatsAppOutlined />
          </span>
          <span className="otp-channel-text">
            <span className="otp-channel-title">
              WhatsApp
              <span className="otp-channel-pill">Recommended</span>
            </span>
            <span className="otp-channel-sub">Instant • Global</span>
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={activeChannel === "sms"}
          disabled={!isIndian}
          className={`otp-channel-option otp-channel-sms ${
            activeChannel === "sms" ? "is-selected" : ""
          } ${!isIndian ? "is-disabled" : ""}`}
          onClick={() => {
            if (isIndian && onChange) onChange("sms");
          }}
        >
          <span className="otp-channel-icon">
            <MobileOutlined />
          </span>
          <span className="otp-channel-text">
            <span className="otp-channel-title">SMS</span>
            <span className="otp-channel-sub">
              {isIndian ? "India (+91)" : "India only"}
            </span>
          </span>
        </button>
      </div>
      {!isIndian && (
        <div className="otp-channel-hint">
          SMS supports India (+91) numbers only — WhatsApp is selected for international numbers.
        </div>
      )}
    </div>
  );
};

export default OtpChannelSelector;
