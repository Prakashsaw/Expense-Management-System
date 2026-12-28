import React, { useState } from "react";
import { Form, Input, Button, message, Alert } from "antd";
import {
  UserOutlined,
  MailOutlined,
  SendOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useNavigate, Link } from "react-router-dom";
import axios from "axios";
import Header1 from "../../components/Layout/Header1";
import Footer from "../../components/Layout/Footer";
import PhoneNumberInput, { parsePhoneValue, validatePhoneValue } from "../../components/common/PhoneNumberInput";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import logo from "../../Images/logo.png";
import "../../styles/AuthPages.css";

const RequestForAdminAccess = () => {
  const [loading, setLoading] = useState(false);
  const [requestError, setRequestError] = useState(null);
  const [responseMessage, setResponseMessage] = useState(null);
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const watchedPhone = Form.useWatch("phone", form);
  const isRequestPhoneInvalid =
    Boolean(watchedPhone) &&
    !validatePhoneValue(watchedPhone, "+91", { required: false }).isValid;

  const submitHandler = async (values) => {
    try {
      const phoneCheck = validatePhoneValue(values.phone, "+91", { required: false });
      const parsedPhone = parsePhoneValue(values.phone, "+91");
      if (!phoneCheck.isEmpty && !phoneCheck.isValid) {
        setRequestError(phoneCheck.error);
        return;
      }

      setLoading(true);
      setRequestError(null);
      setResponseMessage(null);

      const { data } = await axios.post(`${BASE_URL}/api/v1/admin/request-access`, {
        name: values.name.trim(),
        email: values.email.trim(),
        phone: parsedPhone.fullNumber || "Not Provided",
        phoneCountryCode: parsedPhone.countryCode || "+91",
      });

      setLoading(false);

      if (data.status === "success") {
        setResponseMessage(data.message);
        message.success("Request submitted successfully!");
        form.resetFields();
        setTimeout(() => {
          navigate("/admin/login");
        }, 3000);
      } else {
        setRequestError(data.message || "Something went wrong.");
      }
    } catch (error) {
      setLoading(false);
      const errMsg = getResponseError(error);
      setRequestError(errMsg);
      message.error(errMsg || "Request failed.");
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
                <div className="auth-brand-title">ExpensePro Admin</div>
                <div className="auth-brand-sub">Access Request</div>
              </div>
            </div>
            <div className="auth-brand-copy">
              <h2>Request administrator privileges.</h2>
              <p>
                Submit your details for review. Approved administrators receive a
                16-character security key directly via email.
              </p>
            </div>
            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><SafetyCertificateOutlined /></span>
                <span>Super Admin-verified approval workflow</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><TeamOutlined /></span>
                <span>View active users &amp; platform insights</span>
              </div>
            </div>
          </aside>

          <section className="auth-form-panel">
            <div className="auth-form-header">
              <h1>Request Admin Access</h1>
              <p>Provide your contact details for administrator review.</p>
            </div>

            {requestError && (
              <Alert
                message={requestError}
                type="error"
                showIcon
                closable
                onClose={() => setRequestError(null)}
                style={{ marginBottom: 14, borderRadius: 10 }}
              />
            )}

            {responseMessage && (
              <Alert
                message={responseMessage}
                type="success"
                showIcon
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
                label="Full Name"
                name="name"
                rules={[
                  { required: true, message: "Please enter your full name!" },
                  { min: 3, message: "Name must be at least 3 characters!" },
                ]}
              >
                <Input
                  prefix={<UserOutlined />}
                  placeholder="Enter your full name"
                  size="large"
                  className="auth-input-modern"
                />
              </Form.Item>

              <Form.Item
                label="Email Address"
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
                label="Phone Number"
                name="phone"
                rules={[
                  {
                    validator: (_, value) => {
                      const res = validatePhoneValue(value, "+91", { required: false });
                      return res.isValid
                        ? Promise.resolve()
                        : Promise.reject(new Error(res.error));
                    },
                  },
                ]}
              >
                <PhoneNumberInput
                  defaultCountryCode="+91"
                  size="large"
                  showValidation={false}
                />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                disabled={loading || isRequestPhoneInvalid}
                icon={<SendOutlined />}
                className="auth-submit-btn"
              >
                {loading ? "Submitting..." : "Submit Request"}
              </Button>
            </Form>

            <p className="auth-switch-text">
              Already have an admin key?{" "}
              <Link to="/admin/login" className="auth-link">
                Admin Sign In
              </Link>
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default RequestForAdminAccess;
