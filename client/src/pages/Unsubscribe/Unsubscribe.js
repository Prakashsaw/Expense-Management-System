import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Spin } from "antd";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  MailOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";
import axios from "axios";
import PublicOrAuthLayout from "../../components/Layout/PublicOrAuthLayout";
import { BASE_URL } from "../../utils/baseURL";
import "./Unsubscribe.css";

const Unsubscribe = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [status, setStatus] = useState("loading"); // loading | success | error
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Missing unsubscribe token. Please use the link provided in your email.");
      return;
    }

    let cancelled = false;
    const processUnsubscribe = async () => {
      try {
        const { data } = await axios.get(
          `${BASE_URL}/api/v1/users/email-unsubscribe`,
          { params: { token } }
        );
        if (cancelled) return;
        if (data.status === "success") {
          setStatus("success");
          setEmail(data.email || "");
          setMessage(data.message);
        } else {
          setStatus("error");
          setMessage(data.message || "Unable to process unsubscribe request.");
        }
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setMessage(
          err.response?.data?.message ||
            "Invalid or expired unsubscribe link. You can manage preferences anytime from My Profile."
        );
      }
    };

    processUnsubscribe();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <PublicOrAuthLayout>
      <div className="unsubscribe-shell">
        <div className="unsubscribe-card">
          {status === "loading" && (
            <div className="unsubscribe-state">
              <Spin size="large" />
              <h2>Updating your email preferences...</h2>
            </div>
          )}

          {status === "success" && (
            <div className="unsubscribe-state">
              <div className="unsubscribe-icon success">
                <CheckCircleOutlined />
              </div>
              <h1>You&rsquo;re Unsubscribed</h1>
              <p className="unsubscribe-desc">
                {email ? (
                  <>
                    <strong>{email}</strong> has been removed from future{" "}
                    <strong>ExpensePro</strong> product update emails.
                  </>
                ) : (
                  message
                )}
              </p>
              <div className="unsubscribe-note">
                <MailOutlined /> Important account emails (OTPs, password resets,
                bill reminders, and account deletion notices) will still be
                delivered as usual.
              </div>
              <div className="unsubscribe-actions">
                <Link to="/user/user-profile?tab=security" className="unsub-btn secondary">
                  Manage Preferences
                </Link>
                <Link to="/" className="unsub-btn primary">
                  Back to Home <ArrowRightOutlined />
                </Link>
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="unsubscribe-state">
              <div className="unsubscribe-icon error">
                <CloseCircleOutlined />
              </div>
              <h1>Unsubscribe Link Invalid</h1>
              <p className="unsubscribe-desc">{message}</p>
              <div className="unsubscribe-actions">
                <Link to="/login" className="unsub-btn primary">
                  Sign In to Manage Settings
                </Link>
                <Link to="/" className="unsub-btn secondary">
                  Back to Home
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </PublicOrAuthLayout>
  );
};

export default Unsubscribe;
