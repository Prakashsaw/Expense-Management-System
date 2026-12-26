import React, { useState, useEffect } from "react";
import { Form, Input, Button, message, Alert } from "antd";
import {
  MailOutlined,
  KeyOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  DashboardOutlined,
} from "@ant-design/icons";
import { useNavigate, Link } from "react-router-dom";
import axios from "axios";
import Header1 from "../../components/Layout/Header1";
import Footer from "../../components/Layout/Footer";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import logo from "../../Images/logo.png";
import "../../styles/AuthPages.css";

const AdminLogin = () => {
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const submitHandler = async (values) => {
    try {
      if (!/^[A-Z0-9]{16}$/.test(values.adminKey)) {
        setLoginError(
          "Admin key must be exactly 16 uppercase alphanumeric characters (A-Z, 0-9)."
        );
        return;
      }

      setLoading(true);
      setLoginError(null);

      const { data } = await axios.post(`${BASE_URL}/api/v1/admin/login`, {
        email: values.email.trim(),
        adminKey: values.adminKey,
      });

      setLoading(false);

      if (data.status === "success") {
        localStorage.setItem(
          "admin",
          JSON.stringify({ ...data.admin, token: data.token || data.admin?.token })
        );
        message.success("Admin login successful");
        navigate("/admin/dashboard");
      } else {
        setLoginError(data.message || "Login failed. Please check your credentials.");
      }
    } catch (error) {
      setLoading(false);
      const errMsg = getResponseError(error);
      setLoginError(errMsg);
      message.error(errMsg || "Login failed.");
    }
  };

  useEffect(() => {
    if (localStorage.getItem("admin")) {
      navigate("/admin/dashboard");
    }
  }, [navigate]);

  return (
    <div className="modern-auth-page">
      <Header1 />
      <main className="modern-auth-main">
        <div className="modern-auth-card">
          <aside className="auth-brand-panel">
            <div className="auth-brand-top">
              <img src={logo} alt="ExpensePro logo" className="auth-brand-logo" />
              <div>
                <div className="auth-brand-title">ExpensePro Admin</div>
                <div className="auth-brand-sub">Management Portal</div>
              </div>
            </div>
            <div className="auth-brand-copy">
              <h2>Authorized Administrator Access.</h2>
              <p>
                Sign in with your approved admin email and 16-character security key
                to monitor accounts and platform activity.
              </p>
            </div>
            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><SafetyCertificateOutlined /></span>
                <span>Protected by signed admin JWT tokens</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><DashboardOutlined /></span>
                <span>User overview, turnover stats &amp; verification status</span>
              </div>
            </div>
          </aside>

          <section className="auth-form-panel">
            <div className="auth-form-header">
              <h1>Admin Sign In</h1>
              <p>Enter your approved email and security admin key.</p>
            </div>

            {loginError && (
              <Alert
                message={loginError}
                type="error"
                showIcon
                closable
                onClose={() => setLoginError(null)}
                style={{ marginBottom: 14, borderRadius: 10 }}
              />
            )}

            <Form
              form={form}
              layout="vertical"
              onFinish={submitHandler}
              autoComplete="off"
              requiredMark="optional"
            >
              <Form.Item
                label="Admin Email"
                name="email"
                rules={[
                  { required: true, message: "Please enter your email!" },
                  { type: "email", message: "Please enter a valid email address!" },
                ]}
              >
                <Input
                  prefix={<MailOutlined />}
                  placeholder="admin@example.com"
                  size="large"
                  className="auth-input-modern"
                />
              </Form.Item>

              <Form.Item
                label="Security Admin Key"
                name="adminKey"
                rules={[
                  { required: true, message: "Please enter your security admin key!" },
                  {
                    pattern: /^[A-Z0-9]{16}$/,
                    message: "Must be 16 uppercase letters/digits (A-Z, 0-9).",
                  },
                ]}
              >
                <Input.Password
                  prefix={<KeyOutlined />}
                  placeholder="16-character admin key"
                  size="large"
                  className="auth-input-modern"
                  maxLength={16}
                />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                icon={<LockOutlined />}
                className="auth-submit-btn"
              >
                {loading ? "Signing in..." : "Sign In to Admin Portal"}
              </Button>
            </Form>

            <p className="auth-switch-text">
              Don&rsquo;t have an admin key?{" "}
              <Link to="/admin/request-access" className="auth-link">
                Request Admin Access
              </Link>
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AdminLogin;
