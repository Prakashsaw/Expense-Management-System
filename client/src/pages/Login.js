import React, { useState, useEffect } from "react";
import { Form, Input, Button, message, Alert } from "antd";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  LockOutlined,
  MailOutlined,
  AreaChartOutlined,
  WalletOutlined,
  BellOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { getResponseError } from "../utils/getResponseError";
import { BASE_URL } from "../utils/baseURL";
import Footer from "../components/Layout/Footer";
import Header1 from "../components/Layout/Header1";
import logo from "../Images/logo.png";
import "../styles/AuthPages.css";

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

const Login = () => {
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const navigate = useNavigate();

  const submitHandler = async (values) => {
    try {
      setLoginError(null);
      setLoading(true);

      const { data } = await axios.post(`${BASE_URL}/api/v1/users/login`, {
        email: values.email.trim(),
        password: values.password,
      });

      setLoading(false);
      message.success("Login successful");
      localStorage.setItem(
        "user",
        JSON.stringify({
          ...data.user,
          refreshToken: data.user.refreshToken || null,
          registeredWith: data.registeredWith || "EMAIL",
        })
      );
      navigate("/user");
    } catch (error) {
      setLoading(false);
      const errMsg = getResponseError(error);
      setLoginError(errMsg);
      message.error(errMsg || "Login failed");
    }
  };

  const handleClickLoginWithGoogle = () => {
    window.open(`${BASE_URL}/auth/google`, "_self");
  };

  useEffect(() => {
    if (localStorage.getItem("user")) {
      navigate("/user");
    }
  }, [navigate]);

  return (
    <div className="modern-auth-page">
      <Header1 />
      <main className="modern-auth-main">
        <div className="modern-auth-card">
          {/* Left Branding Panel */}
          <aside className="auth-brand-panel">
            <div className="auth-brand-top">
              <img src={logo} alt="ExpensePro logo" className="auth-brand-logo" />
              <div>
                <div className="auth-brand-title">ExpensePro</div>
                <div className="auth-brand-sub">Expense Management System</div>
              </div>
            </div>

            <div className="auth-brand-copy">
              <h2>Welcome back to smarter money tracking.</h2>
              <p>
                Sign in to view your live Overview Dashboard, track budgets,
                stay ahead of bills, and manage shared group expenses.
              </p>
            </div>

            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><AreaChartOutlined /></span>
                <span>Interactive cashflow &amp; category charts</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><WalletOutlined /></span>
                <span>Real-time budget progress &amp; alerts</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><BellOutlined /></span>
                <span>Automated email bill reminders</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><TeamOutlined /></span>
                <span>Easy group splitting &amp; settlements</span>
              </div>
            </div>
          </aside>

          {/* Right Form Panel */}
          <section className="auth-form-panel">
            <div className="auth-form-header">
              <h1>Sign in</h1>
              <p>Enter your credentials to access your account.</p>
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

              <Form.Item
                label="Password"
                name="password"
                rules={[{ required: true, message: "Please enter your password." }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  className="auth-input-modern"
                  placeholder="Enter your password"
                  size="large"
                />
              </Form.Item>

              <div className="auth-row-between">
                <Link to="/forgot-password" className="auth-link">
                  Forgot password?
                </Link>
              </div>

              {loginError && (
                <Alert
                  message={loginError}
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
                {loading ? "Signing in..." : "Sign In"}
              </Button>
            </Form>

            <div className="auth-divider">or</div>

            <button
              type="button"
              className="auth-google-btn"
              onClick={handleClickLoginWithGoogle}
            >
              <GoogleIcon />
              <span>Continue with Google</span>
            </button>

            <p className="auth-switch-text">
              Don&rsquo;t have an account?{" "}
              <Link to="/register" className="auth-link">
                Create account
              </Link>
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Login;
