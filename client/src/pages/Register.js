import React, { useState, useEffect } from "react";
import { Form, Input, Button, message, Alert, Checkbox, Modal, Tag } from "antd";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  LockOutlined,
  MailOutlined,
  UserOutlined,
  SafetyCertificateOutlined,
  AreaChartOutlined,
  WalletOutlined,
  TeamOutlined,
  CheckCircleOutlined,
  PhoneOutlined,
} from "@ant-design/icons";
import PhoneNumberInput, {
  parsePhoneValue,
  validatePhoneValue,
  formatPhoneDisplay,
} from "../components/common/PhoneNumberInput";
import OtpChannelSelector, {
  usePhoneOtpConfig,
} from "../components/common/OtpChannelSelector";
import OTPInput from "../components/OTPInput";
import { getResponseError } from "../utils/getResponseError";
import { BASE_URL } from "../utils/baseURL";
import Footer from "../components/Layout/Footer";
import Header1 from "../components/Layout/Header1";
import logo from "../Images/logo.png";
import "../styles/AuthPages.css";

const TERMS_VERSION = "2026-12";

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

const Register = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [registerError, setRegisterError] = useState(null);
  const [responseMessage, setResponseMessage] = useState(null);
  const [phoneValue, setPhoneValue] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [otpModalVisible, setOtpModalVisible] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const otpConfig = usePhoneOtpConfig();
  const [otpChannel, setOtpChannel] = useState("whatsapp");
  const [otpSentChannel, setOtpSentChannel] = useState("whatsapp");
  const [otpFallbackUsed, setOtpFallbackUsed] = useState(false);

  const phoneCheck = validatePhoneValue(phoneValue, "+91", { required: false });
  const isRegisterPhoneInvalid = !phoneCheck.isEmpty && !phoneCheck.isValid;
  const isPhoneVerifiedForCurrent =
    !phoneCheck.isEmpty &&
    phoneCheck.isValid &&
    verifiedPhone === phoneCheck.fullNumber;
  const needsPhoneVerification =
    !phoneCheck.isEmpty && phoneCheck.isValid && !isPhoneVerifiedForCurrent;

  useEffect(() => {
    if (!otpConfig.loading && otpConfig.defaultChannel) {
      setOtpChannel(otpConfig.defaultChannel);
    }
  }, [otpConfig.loading, otpConfig.defaultChannel]);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  const handleOpenPhoneOtpModal = () => {
    if (!phoneCheck.isValid || phoneCheck.isEmpty) return;
    setOtpModalVisible(true);
    setOtpSent(false);
    setOtpCode("");
    setOtpError(null);
    setOtpFallbackUsed(false);
  };

  const handleSendSignupPhoneOtp = async () => {
    if (!phoneCheck.isValid || phoneCheck.isEmpty) {
      setOtpError(phoneCheck.error || "Please enter a valid mobile number.");
      return;
    }
    const channelToSend =
      phoneCheck.countryCode && phoneCheck.countryCode !== "+91"
        ? "whatsapp"
        : otpChannel;
    try {
      setSendingOtp(true);
      setOtpError(null);
      const { data } = await axios.post(`${BASE_URL}/api/v1/users/send-phone-otp`, {
        phoneNumber: phoneCheck.fullNumber,
        phoneCountryCode: phoneCheck.countryCode,
        channel: channelToSend,
      });
      const activeCh = data?.channel || channelToSend;
      setOtpSent(true);
      setOtpSentChannel(activeCh);
      setOtpFallbackUsed(Boolean(data?.fallbackUsed));
      setOtpCooldown(data?.cooldownSeconds || 60);
      message.success(
        data?.message ||
          `OTP sent via ${activeCh === "whatsapp" ? "WhatsApp" : "SMS"}!`
      );
    } catch (error) {
      const retryAfter = error.response?.data?.retryAfterSeconds;
      if (retryAfter && Number(retryAfter) > 0) {
        setOtpCooldown(Number(retryAfter));
      }
      const errMsg = getResponseError(error);
      setOtpError(errMsg);
      message.error(errMsg || "Failed to send OTP.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifySignupPhoneOtp = async () => {
    if (otpCode.length !== 6) {
      setOtpError("Please enter a valid 6-digit OTP.");
      return;
    }
    try {
      setVerifyingOtp(true);
      setOtpError(null);
      await axios.post(`${BASE_URL}/api/v1/users/verify-phone-otp`, {
        phoneNumber: phoneCheck.fullNumber,
        phoneCountryCode: phoneCheck.countryCode,
        otp: otpCode,
      });
      setVerifiedPhone(phoneCheck.fullNumber);
      setOtpModalVisible(false);
      setOtpSent(false);
      setOtpCode("");
      setOtpError(null);
      setOtpFallbackUsed(false);
      message.success("Phone number verified! You can now complete registration.");
    } catch (error) {
      const errMsg = getResponseError(error);
      setOtpError(errMsg);
      message.error(errMsg || "Invalid or expired OTP.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const submitHandler = async (values) => {
    try {
      setRegisterError(null);
      setResponseMessage(null);

      // Double-check explicit Terms & Privacy consent
      if (values.acceptedTerms !== true) {
        setRegisterError(
          "You must agree to the Terms & Conditions and Privacy Policy to sign up."
        );
        return;
      }

      // Optional phone validation + mandatory OTP verification if phone was provided
      const submitPhoneCheck = validatePhoneValue(values.phoneNumber, "+91", { required: false });
      const parsedPhone = parsePhoneValue(values.phoneNumber, "+91");
      if (!submitPhoneCheck.isEmpty && !submitPhoneCheck.isValid) {
        setRegisterError(submitPhoneCheck.error);
        return;
      }
      if (!submitPhoneCheck.isEmpty && verifiedPhone !== submitPhoneCheck.fullNumber) {
        setRegisterError(
          "Please verify your phone number with OTP before completing registration, or leave it blank."
        );
        return;
      }

      if (values.password !== values.confirmPassword) {
        setRegisterError("Password and confirm password must match.");
        return;
      }

      setLoading(true);
      await axios.post(`${BASE_URL}/api/v1/users/register`, {
        name: values.name.trim(),
        email: values.email.trim(),
        phoneNumber: parsedPhone.fullNumber || "Not Provided",
        phoneCountryCode: parsedPhone.countryCode || "+91",
        password: values.password,
        acceptedTerms: true,
        termsVersion: TERMS_VERSION,
      });

      setLoading(false);
      message.success("Registration successful!");
      setResponseMessage(
        "Account created! Please check your email for the verification link."
      );
      setTimeout(() => {
        navigate("/signup-success");
      }, 1000);
    } catch (error) {
      setLoading(false);
      setResponseMessage(null);
      const errMsg = getResponseError(error);
      setRegisterError(errMsg);
      message.error(errMsg || "Registration failed");
    }
  };

  const handleClickSignUpWithGoogle = () => {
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
        <div className="modern-auth-card signup-card">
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
              <h2>Start tracking every rupee in minutes.</h2>
              <p>
                Create your free account to organize expenses, hit monthly
                budgets, and split bills with roommates, friends, or family.
              </p>
            </div>

            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><SafetyCertificateOutlined /></span>
                <span>Bcrypt-encrypted passwords &amp; JWT sessions</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><AreaChartOutlined /></span>
                <span>Visual insights &amp; one-click Excel exports</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><WalletOutlined /></span>
                <span>Custom categories &amp; flexible budgets</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><TeamOutlined /></span>
                <span>Shared groups with balance settlements</span>
              </div>
            </div>
          </aside>

          {/* Right Compact Form Panel */}
          <section className="auth-form-panel compact">
            <div className="auth-form-header">
              <h1>Create account</h1>
              <p>Fill in your details below to get started.</p>
            </div>

            <Form
              layout="vertical"
              initialValues={{ acceptedTerms: false }}
              onFinish={submitHandler}
              autoComplete="off"
              requiredMark="optional"
            >
              <div className="auth-grid-2">
                <Form.Item
                  label="Full Name"
                  name="name"
                  rules={[{ required: true, message: "Please enter your name." }]}
                >
                  <Input
                    prefix={<UserOutlined />}
                    className="auth-input-modern"
                    placeholder="John Doe"
                  />
                </Form.Item>

                <Form.Item
                  label="Phone Number"
                  name="phoneNumber"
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
                  extra={
                    isPhoneVerifiedForCurrent ? (
                      <Tag
                        color="green"
                        icon={<CheckCircleOutlined />}
                        style={{ marginTop: 6, marginBottom: 0 }}
                      >
                        Verified ({formatPhoneDisplay(phoneCheck.fullNumber, phoneCheck.countryCode)})
                      </Tag>
                    ) : needsPhoneVerification ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          marginTop: 6,
                          flexWrap: "wrap",
                        }}
                      >
                        <span style={{ fontSize: 12, color: "var(--warning-color, #d97706)" }}>
                          Verify with OTP to continue
                        </span>
                        <Button
                          type="primary"
                          size="small"
                          onClick={handleOpenPhoneOtpModal}
                        >
                          Verify
                        </Button>
                      </div>
                    ) : null
                  }
                >
                  <PhoneNumberInput
                    defaultCountryCode="+91"
                    size="large"
                    className="auth-phone-input"
                    showValidation={false}
                    onChange={(val) => {
                      const nextVal = val || "";
                      setPhoneValue(nextVal);
                      const nextParsed = parsePhoneValue(nextVal, "+91");
                      if (!nextParsed.fullNumber || nextParsed.fullNumber !== verifiedPhone) {
                        setVerifiedPhone("");
                      }
                    }}
                  />
                </Form.Item>
              </div>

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
                />
              </Form.Item>

              <div className="auth-grid-2">
                <Form.Item
                  label="Password"
                  name="password"
                  rules={[
                    { required: true, message: "Please create a password." },
                    { min: 8, message: "At least 8 characters." },
                  ]}
                  tooltip="Use 8+ chars with uppercase, lowercase, number, and symbol."
                >
                  <Input.Password
                    prefix={<LockOutlined />}
                    className="auth-input-modern"
                    placeholder="Strong password"
                  />
                </Form.Item>

                <Form.Item
                  label="Confirm Password"
                  name="confirmPassword"
                  dependencies={["password"]}
                  rules={[
                    { required: true, message: "Please confirm your password." },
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
                    placeholder="Re-enter password"
                  />
                </Form.Item>
              </div>

              <Form.Item
                name="acceptedTerms"
                valuePropName="checked"
                className="auth-terms-item"
                rules={[
                  {
                    validator: (_, value) =>
                      value === true
                        ? Promise.resolve()
                        : Promise.reject(
                            new Error(
                              "Please accept the Terms & Conditions and Privacy Policy."
                            )
                          ),
                  },
                ]}
              >
                <Checkbox>
                  <span className="auth-terms-text">
                    I agree to the{" "}
                    <Link
                      className="auth-link"
                      to="/terms-conditions"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Terms &amp; Conditions
                    </Link>{" "}
                    and{" "}
                    <Link
                      className="auth-link"
                      to="/privacy-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </Checkbox>
              </Form.Item>

              {registerError && (
                <Alert
                  message={registerError}
                  type="error"
                  showIcon
                  style={{ marginBottom: 12, borderRadius: 10 }}
                />
              )}
              {responseMessage && (
                <Alert
                  message={responseMessage}
                  type="success"
                  showIcon
                  style={{ marginBottom: 12, borderRadius: 10 }}
                />
              )}

              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                disabled={loading || isRegisterPhoneInvalid || needsPhoneVerification}
                className="auth-submit-btn"
              >
                {loading ? "Creating account..." : "Create Account"}
              </Button>
            </Form>

            <div className="auth-divider">or</div>

            <button
              type="button"
              className="auth-google-btn"
              onClick={handleClickSignUpWithGoogle}
            >
              <GoogleIcon />
              <span>Sign up with Google</span>
            </button>
            <p className="auth-google-note">
              By signing up with Google, you agree to our{" "}
              <Link to="/terms-conditions" target="_blank" rel="noopener noreferrer" className="auth-link">
                Terms
              </Link>{" "}
              and{" "}
              <Link to="/privacy-policy" target="_blank" rel="noopener noreferrer" className="auth-link">
                Privacy Policy
              </Link>
              .
            </p>

            <p className="auth-switch-text">
              Already have an account?{" "}
              <Link to="/login" className="auth-link">
                Sign in
              </Link>
            </p>
          </section>
        </div>
      </main>
      <Footer />

      {/* Phone OTP Verification Modal (required only if user enters a phone number) */}
      <Modal
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <PhoneOutlined style={{ color: "var(--primary-color, #2563eb)" }} />
            Verify Phone Number
          </span>
        }
        open={otpModalVisible}
        onCancel={() => {
          if (verifyingOtp) return;
          setOtpModalVisible(false);
          setOtpSent(false);
          setOtpCode("");
          setOtpError(null);
        }}
        footer={null}
        width={480}
        closable={!verifyingOtp}
        maskClosable={!verifyingOtp}
      >
        <div style={{ padding: "12px 0" }}>
          {!otpSent ? (
            <>
              <p style={{ marginBottom: 14, fontSize: 15 }}>
                We will send a 6-digit verification code to{" "}
                <strong>
                  {formatPhoneDisplay(phoneCheck.fullNumber, phoneCheck.countryCode)}
                </strong>
                .
              </p>
              <OtpChannelSelector
                value={otpChannel}
                onChange={setOtpChannel}
                config={otpConfig}
                isIndian={(phoneCheck.countryCode || "+91") === "+91"}
              />
              {otpError && (
                <Alert
                  message={otpError}
                  type="error"
                  showIcon
                  style={{ marginBottom: 14 }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <Button onClick={() => setOtpModalVisible(false)}>Cancel</Button>
                <Button
                  type="primary"
                  onClick={handleSendSignupPhoneOtp}
                  loading={sendingOtp}
                  disabled={!phoneCheck.isValid || otpCooldown > 0}
                >
                  {otpCooldown > 0 ? `Send OTP (${otpCooldown}s)` : "Send OTP"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p style={{ marginBottom: 14, fontSize: 15 }}>
                Enter the 6-digit OTP sent via{" "}
                <strong>{otpSentChannel === "whatsapp" ? "WhatsApp" : "SMS"}</strong> to{" "}
                <strong>
                  {formatPhoneDisplay(phoneCheck.fullNumber, phoneCheck.countryCode)}
                </strong>
                :
              </p>
              {otpFallbackUsed && (
                <Alert
                  message="WhatsApp was unavailable, so we sent your OTP via SMS."
                  type="info"
                  showIcon
                  style={{ marginBottom: 14 }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
                <OTPInput otp={otpCode.split("")} onChange={(val) => setOtpCode(val)} />
              </div>
              {otpError && (
                <Alert
                  message={otpError}
                  type="error"
                  showIcon
                  style={{ marginBottom: 14 }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Button
                  type="link"
                  onClick={handleSendSignupPhoneOtp}
                  loading={sendingOtp}
                  disabled={sendingOtp || otpCooldown > 0}
                >
                  {otpCooldown > 0 ? `Resend OTP in ${otpCooldown}s` : "Resend OTP"}
                </Button>
                <div style={{ display: "flex", gap: 8 }}>
                  <Button
                    onClick={() => {
                      setOtpModalVisible(false);
                      setOtpSent(false);
                      setOtpCode("");
                      setOtpError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="primary"
                    onClick={handleVerifySignupPhoneOtp}
                    loading={verifyingOtp}
                    disabled={otpCode.length !== 6}
                  >
                    Verify
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default Register;
