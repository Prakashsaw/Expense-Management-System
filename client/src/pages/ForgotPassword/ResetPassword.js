import React, { useState } from "react";
import { Alert, Button, Form, Input, message } from "antd";
import { LockOutlined, SafetyCertificateOutlined, CheckCircleOutlined } from "@ant-design/icons";
import { useNavigate, useParams, Link } from "react-router-dom";
import axios from "axios";
import { getResponseError } from "../../utils/getResponseError";
import { BASE_URL } from "../../utils/baseURL";
import Header1 from "../../components/Layout/Header1";
import Footer from "../../components/Layout/Footer";
import logo from "../../Images/logo.png";
import "../../styles/AuthPages.css";

const ResetPassword = () => {
  const [loading, setLoading] = useState(false);
  const [resetPasswordError, setResetPasswordError] = useState(null);
  const navigate = useNavigate();
  const { expenseAppUserId, token } = useParams();

  const submitHandler = async (values) => {
    try {
      setResetPasswordError(null);
      if (values.password.length < 8) {
        setResetPasswordError("Password must be at least 8 characters long.");
        return;
      }
      if (values.password !== values.confirmPassword) {
        setResetPasswordError("Password and confirm password must match.");
        return;
      }

      setLoading(true);
      await axios.post(
        `${BASE_URL}/api/v1/users/reset-password/${expenseAppUserId}/${token}`,
        values
      );
      setLoading(false);
      message.success("Password reset successfully!");
      navigate("/password-reset-success");
    } catch (error) {
      setLoading(false);
      const errMsg = getResponseError(error);
      setResetPasswordError(errMsg);
      message.error(errMsg || "Failed to reset password.");
    }
  };

  return (
    <div className="modern-auth-page">
      <Header1 />
      <main className="modern-auth-main">
        <div className="modern-auth-card">
          <aside className="auth-brand-panel">
            <div className="auth-brand-top">
              <img src={logo} alt="ExpensePro logo" className="auth-brand-logo" />
              <div>
                <div className="auth-brand-title">ExpensePro</div>
                <div className="auth-brand-sub">Secure Password Reset</div>
              </div>
            </div>
            <div className="auth-brand-copy">
              <h2>Choose a strong new password.</h2>
              <p>
                Pick a password you don&rsquo;t use elsewhere to keep your financial
                records and groups safe.
              </p>
            </div>
            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><CheckCircleOutlined /></span>
                <span>Minimum 8 characters with uppercase, lowercase, number &amp; symbol</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><SafetyCertificateOutlined /></span>
                <span>Instant update across all sessions</span>
              </div>
            </div>
          </aside>

          <section className="auth-form-panel">
            <div className="auth-form-header">
              <h1>Create new password</h1>
              <p>Enter and confirm your new password below.</p>
            </div>

            <Form
              layout="vertical"
              onFinish={submitHandler}
              autoComplete="off"
              requiredMark="optional"
            >
              <Form.Item
                label="New Password"
                name="password"
                rules={[
                  { required: true, message: "Please enter a new password." },
                  { min: 8, message: "At least 8 characters." },
                ]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  className="auth-input-modern"
                  placeholder="Enter new password"
                  size="large"
                />
              </Form.Item>

              <Form.Item
                label="Confirm New Password"
                name="confirmPassword"
                dependencies={["password"]}
                rules={[
                  { required: true, message: "Please confirm your new password." },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!value || getFieldValue("password") === value) {
                        return Promise.resolve();
                      }
                      return Promise.reject(new Error("Passwords do not match."));
                    },
                  }),
                ]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  className="auth-input-modern"
                  placeholder="Re-enter new password"
                  size="large"
                />
              </Form.Item>

              {resetPasswordError && (
                <Alert
                  message={resetPasswordError}
                  type="error"
                  showIcon
                  style={{ marginBottom: 14, borderRadius: 10 }}
                />
              )}

              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                className="auth-submit-btn"
              >
                {loading ? "Updating..." : "Reset Password"}
              </Button>
            </Form>

            <p className="auth-switch-text">
              Remembered it?{" "}
              <Link to="/login" className="auth-link">
                Sign in
              </Link>
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ResetPassword;
