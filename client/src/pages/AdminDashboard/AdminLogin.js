import React, { useState, useEffect } from "react";
import { Form, Input, Button, message, Alert, Tag } from "antd";
import {
  MailOutlined,
  KeyOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  DashboardOutlined,
  ArrowLeftOutlined,
  MobileOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useNavigate, Link } from "react-router-dom";
import axios from "axios";
import Header1 from "../../components/Layout/Header1";
import Footer from "../../components/Layout/Footer";
import OTPInput from "../../components/OTPInput";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import logo from "../../Images/logo.png";
import "../../styles/AuthPages.css";

const formatCountdown = (totalSeconds) => {
  const s = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

const AdminLogin = () => {
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [step, setStep] = useState(1); // 1 = Email + Admin Key, 2 = 2FA Challenge

  // Step 2 challenge state
  const [challengeToken, setChallengeToken] = useState("");
  const [challengeMethod, setChallengeMethod] = useState("EMAIL_OTP"); // "TOTP" | "EMAIL_OTP"
  const [maskedEmail, setMaskedEmail] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [otpValue, setOtpValue] = useState("");
  const [backupCodeValue, setBackupCodeValue] = useState("");
  const [backupCodesRemaining, setBackupCodesRemaining] = useState(null);
  const [expiresLeft, setExpiresLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendsRemaining, setResendsRemaining] = useState(3);
  const [resending, setResending] = useState(false);

  const navigate = useNavigate();
  const [form] = Form.useForm();

  useEffect(() => {
    if (localStorage.getItem("admin")) {
      navigate("/admin/dashboard");
    }
  }, [navigate]);

  // Countdown timers for challenge expiry & Email OTP resend cooldown
  useEffect(() => {
    if (step !== 2) return;
    const timer = setInterval(() => {
      setExpiresLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const resetToStep1 = () => {
    setStep(1);
    setChallengeToken("");
    setOtpValue("");
    setBackupCodeValue("");
    setUseBackupCode(false);
    setLoginError(null);
    setExpiresLeft(0);
    setResendCooldown(0);
  };

  // Step 1: Verify email + 16-char admin key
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

      if (data.status === "otp_required" && data.challengeToken) {
        setChallengeToken(data.challengeToken);
        setChallengeMethod(data.method || "EMAIL_OTP");
        setMaskedEmail(data.maskedEmail || values.email.trim());
        setBackupCodesRemaining(
          typeof data.backupCodesRemaining === "number"
            ? data.backupCodesRemaining
            : null
        );
        setExpiresLeft(data.expiresInSeconds || 300);
        setResendCooldown(data.cooldownSeconds || 0);
        setResendsRemaining(data.maxResends ?? 3);
        setUseBackupCode(false);
        setOtpValue("");
        setBackupCodeValue("");
        setStep(2);
        message.info(
          data.method === "TOTP"
            ? "Enter the 6-digit code from your Authenticator App."
            : `Verification code sent to ${data.maskedEmail || "your email"}.`
        );
      } else {
        setLoginError(data.message || "Login failed. Please check your credentials.");
      }
    } catch (error) {
      const errMsg = getResponseError(error);
      setLoginError(errMsg);
      message.error(errMsg || "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify TOTP / Backup Recovery Code / Email OTP
  const handleVerify2FA = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (expiresLeft <= 0) {
      setLoginError("Your verification session expired. Please sign in again.");
      return;
    }

    const activeCodeType =
      challengeMethod === "TOTP"
        ? useBackupCode
          ? "BACKUP_CODE"
          : "TOTP"
        : "EMAIL_OTP";

    const codeToSend =
      activeCodeType === "BACKUP_CODE" ? backupCodeValue.trim() : otpValue.trim();

    if (activeCodeType === "BACKUP_CODE" && codeToSend.replace(/[^A-Za-z0-9]/g, "").length !== 8) {
      setLoginError("Please enter your 8-character backup recovery code (e.g., ABCD-EFGH).");
      return;
    }
    if (activeCodeType !== "BACKUP_CODE" && codeToSend.length !== 6) {
      setLoginError("Please enter the full 6-digit verification code.");
      return;
    }

    try {
      setLoading(true);
      setLoginError(null);

      const { data } = await axios.post(`${BASE_URL}/api/v1/admin/login/verify-2fa`, {
        challengeToken,
        code: codeToSend,
        codeType: activeCodeType,
      });

      if (data.status === "success" && (data.token || data.admin?.token)) {
        const finalToken = data.token || data.admin?.token;
        const finalRefreshToken = data.refreshToken || data.admin?.refreshToken || "";
        localStorage.setItem(
          "admin",
          JSON.stringify({
            ...data.admin,
            token: finalToken,
            refreshToken: finalRefreshToken,
            accessTokenExpiresIn:
              data.accessTokenExpiresIn || data.admin?.accessTokenExpiresIn || "",
            accessTokenExpiresAt:
              data.accessTokenExpiresAt || data.admin?.accessTokenExpiresAt || "",
          })
        );
        if (data.usedBackupCode) {
          message.warning(
            `Signed in using a backup code (${data.backupCodesRemaining} remaining). Consider regenerating codes soon.`
          );
        } else {
          message.success("Admin login successful!");
        }
        navigate("/admin/dashboard");
      } else {
        setLoginError(data.message || "Verification failed.");
      }
    } catch (error) {
      const errCode = error.response?.data?.code;
      const errMsg = getResponseError(error);
      setLoginError(errMsg);
      if (
        errCode === "CHALLENGE_INVALID" ||
        errCode === "CHALLENGE_EXPIRED" ||
        errCode === "CHALLENGE_LOCKED"
      ) {
        message.error(errMsg || "Session expired. Please start again.");
        setExpiresLeft(0);
      }
    } finally {
      setLoading(false);
    }
  };

  // Resend Email OTP (only for accounts without TOTP enrolled)
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resendsRemaining <= 0) return;
    try {
      setResending(true);
      setLoginError(null);
      const { data } = await axios.post(`${BASE_URL}/api/v1/admin/login/resend-otp`, {
        challengeToken,
      });
      if (data.status === "success") {
        if (data.challengeToken) setChallengeToken(data.challengeToken);
        setExpiresLeft(data.expiresInSeconds || 300);
        setResendCooldown(data.cooldownSeconds || 60);
        setResendsRemaining(
          typeof data.resendsRemaining === "number"
            ? data.resendsRemaining
            : Math.max(0, resendsRemaining - 1)
        );
        setOtpValue("");
        message.success(data.message || "Fresh verification code sent!");
      }
    } catch (error) {
      const retryAfter = error.response?.data?.retryAfterSeconds;
      if (retryAfter && Number(retryAfter) > 0) setResendCooldown(Number(retryAfter));
      setLoginError(getResponseError(error) || "Failed to resend code.");
    } finally {
      setResending(false);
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
                <div className="auth-brand-sub">Protected Portal</div>
              </div>
            </div>
            <div className="auth-brand-copy">
              <h2>
                {step === 1
                  ? "Authorized Administrator Access."
                  : "Two-Factor Verification."}
              </h2>
              <p>
                {step === 1
                  ? "Sign in with your approved admin email and 16-character security key. Every login is protected by Two-Factor Authentication."
                  : challengeMethod === "TOTP"
                  ? "Your account is protected by an Authenticator App (TOTP). Enter your live 6-digit code or a single-use backup recovery code."
                  : `We sent a single-use 6-digit verification code to ${maskedEmail}. Once signed in, you can upgrade to an Authenticator App in Admin Profile.`}
              </p>
            </div>
            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><SafetyCertificateOutlined /></span>
                <span>TOTP Authenticator App &amp; backup recovery codes</span>
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-icon"><DashboardOutlined /></span>
                <span>Replay protection, lockout guard &amp; signed JWTs</span>
              </div>
            </div>
          </aside>

          <section className="auth-form-panel">
            {step === 1 ? (
              <>
                <div className="auth-form-header">
                  <h1>Admin Sign In</h1>
                  <p>Step 1 of 2 — Enter your approved email and security admin key.</p>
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
                    {loading ? "Verifying..." : "Continue to 2FA Verification"}
                  </Button>
                </Form>

                <p className="auth-switch-text">
                  Don&rsquo;t have an admin key?{" "}
                  <Link to="/admin/request-access" className="auth-link">
                    Request Admin Access
                  </Link>
                </p>
              </>
            ) : (
              <>
                <div className="auth-form-header">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
                    <Tag color={challengeMethod === "TOTP" ? "green" : "blue"} icon={challengeMethod === "TOTP" ? <MobileOutlined /> : <MailOutlined />}>
                      {challengeMethod === "TOTP"
                        ? useBackupCode
                          ? "Backup Recovery Code"
                          : "Authenticator App (TOTP)"
                        : "Email OTP Verification"}
                    </Tag>
                    <Tag color={expiresLeft <= 60 ? "error" : "default"} icon={<ClockCircleOutlined />}>
                      {expiresLeft > 0 ? formatCountdown(expiresLeft) : "Expired"}
                    </Tag>
                  </div>
                  <h1>
                    {useBackupCode
                      ? "Enter Backup Code"
                      : challengeMethod === "TOTP"
                      ? "Enter Authenticator Code"
                      : "Check Your Email"}
                  </h1>
                  <p>
                    {useBackupCode
                      ? `Enter one of your single-use recovery codes (${backupCodesRemaining ?? "?"} remaining).`
                      : challengeMethod === "TOTP"
                      ? "Step 2 of 2 — Open your Authenticator App and enter the 6-digit code."
                      : `Step 2 of 2 — Enter the 6-digit code sent to ${maskedEmail}.`}
                  </p>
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

                <form onSubmit={handleVerify2FA}>
                  {useBackupCode ? (
                    <div style={{ marginBottom: 18 }}>
                      <label
                        htmlFor="backup-code-input"
                        style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: 6, color: "var(--text-secondary)" }}
                      >
                        8-Character Backup Recovery Code
                      </label>
                      <Input
                        id="backup-code-input"
                        prefix={<KeyOutlined />}
                        placeholder="ABCD-EFGH"
                        value={backupCodeValue}
                        onChange={(e) => setBackupCodeValue(e.target.value.toUpperCase())}
                        size="large"
                        maxLength={12}
                        className="auth-input-modern"
                        autoFocus
                        style={{ fontFamily: "monospace", letterSpacing: 2, textAlign: "center" }}
                      />
                    </div>
                  ) : (
                    <div style={{ display: "flex", justifyContent: "center", margin: "18px 0 22px" }}>
                      <OTPInput
                        otp={otpValue.split("")}
                        onChange={(v) => setOtpValue(v)}
                      />
                    </div>
                  )}

                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={loading}
                    disabled={
                      expiresLeft <= 0 ||
                      (useBackupCode
                        ? backupCodeValue.replace(/[^A-Za-z0-9]/g, "").length !== 8
                        : otpValue.length !== 6)
                    }
                    icon={<SafetyCertificateOutlined />}
                    className="auth-submit-btn"
                  >
                    {loading ? "Verifying..." : "Verify & Sign In"}
                  </Button>
                </form>

                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginTop: 18 }}>
                  {challengeMethod === "TOTP" ? (
                    <Button
                      type="link"
                      onClick={() => {
                        setUseBackupCode((prev) => !prev);
                        setLoginError(null);
                        setOtpValue("");
                        setBackupCodeValue("");
                      }}
                      style={{ padding: 0 }}
                    >
                      {useBackupCode
                        ? "Use 6-digit Authenticator App code instead"
                        : "Lost your phone? Use a backup recovery code"}
                    </Button>
                  ) : (
                    <Button
                      type="link"
                      icon={<ReloadOutlined />}
                      loading={resending}
                      disabled={resending || resendCooldown > 0 || resendsRemaining <= 0}
                      onClick={handleResendOtp}
                      style={{ padding: 0 }}
                    >
                      {resendsRemaining <= 0
                        ? "No resends remaining"
                        : resendCooldown > 0
                        ? `Resend code in ${resendCooldown}s (${resendsRemaining} left)`
                        : `Resend verification code (${resendsRemaining} left)`}
                    </Button>
                  )}

                  <Button
                    type="text"
                    icon={<ArrowLeftOutlined />}
                    onClick={resetToStep1}
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Back to Sign In
                  </Button>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AdminLogin;
