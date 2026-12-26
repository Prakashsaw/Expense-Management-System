import React, { useState } from "react";
import { Alert, Button, Form, Input, message } from "antd";
import {
  MailOutlined,
  SafetyCertificateOutlined,
  LockOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import Header1 from "../../components/Layout/Header1";
import Footer from "../../components/Layout/Footer";
import logo from "../../Images/logo.png";
import "../../styles/AuthPages.css";

const ForgotPassword = () => {
  const [loading, setLoading] = useState(false);
  const [forgotPasswordError, setForgotPasswordError] = useState(null);
  const navigate = useNavigate();

  const submitHandler = async (values) => {
    try {
      setForgotPasswordError(null);
      setLoading(true);
      await axios.post(`${BASE_URL}/api/v1/users/send-reset-password-email`, {
        email: values.email.trim(),
      });
      setLoading(false);
      message.success("Password reset link sent to your email!");
      navigate("/forgot-email-sent");
    } catch (error) {
      setLoading(false);
      const errMsg = getResponseError(error);
      setForgotPasswordError(errMsg);
      message.error(errMsg || "Failed to send password reset email.");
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
                <div className="auth-brand-sub">Account Recovery</div>
              </div>
            </div>
            <div className="auth-brand-copy">
              <h2>Forgot your password? No worries.</h2>
              <p>
                Enter the email address registered with your account and we&rsquo;ll
                send a secure, time-limited link to reset your password.
              </p>
            </div>
            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><SafetyCertificateOutlined /></span>
                <span>One-time encrypted reset token</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><LockOutlined /></span>
                <span>All passwords hashed with Bcrypt</span>
              </div>
            </div>
          </aside>

          <section className="auth-form-panel">
            <div className="auth-form-header">
              <h1>Reset access</h1>
              <p>We&rsquo;ll email you instructions to create a new password.</p>
            </div>

            <Form
              layout="vertical"
              onFinish={submitHandler}
              autoComplete="off"
              requiredMark="optional"
            >
              <Form.Item
                label="Email Address"
                name="email"
                rules={[
                  { required: true, message: "Please enter your email address." },
                  { type: "email", message: "Please enter a valid email address." },
                ]}
              >
                <Input
                  prefix={<MailOutlined />}
                  className="auth-input-modern"
                  type="email"
                  placeholder="you@example.com"
                  size="large"
                />
              </Form.Item>

              {forgotPasswordError && (
                <Alert
                  message={forgotPasswordError}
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
                {loading ? "Sending link..." : "Send Reset Link"}
              </Button>
            </Form>

            <p className="auth-switch-text">
              <Link to="/login" className="auth-link">
                <ArrowLeftOutlined /> Back to Sign In
              </Link>
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ForgotPassword;
