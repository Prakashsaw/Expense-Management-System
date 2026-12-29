import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CloseOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { BASE_URL } from "../../utils/baseURL";
import logo from "../../Images/logo.png";
import "./GoogleSignInPrompt.css";

const DISMISS_KEY = "expensepro_google_prompt_dismissed";

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.81-.07-1.6-.21-2.36H12v4.47h6.45c-.28 1.5-1.12 2.77-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.74z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1C3.24 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28v-3.1H1.27A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0 7.31 0 3.24 2.7 1.27 6.62l4 3.1C6.22 6.88 8.87 4.77 12 4.77z"
    />
  </svg>
);

const GoogleSignInPrompt = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Only show for signed-out visitors who haven't dismissed it this session
    if (localStorage.getItem("user")) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // ignore storage errors
    }

    const timer = setTimeout(() => {
      setVisible(true);
    }, 1200);

    return () => clearTimeout(timer);
  }, []);

  // Let floating banners (e.g., PWA install prompt) avoid overlapping on mobile
  useEffect(() => {
    if (!visible) {
      document.body.classList.remove("has-google-prompt");
      return undefined;
    }
    document.body.classList.add("has-google-prompt");
    return () => {
      document.body.classList.remove("has-google-prompt");
    };
  }, [visible]);

  const handleDismiss = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  if (!visible) return null;

  return (
    <aside
      className="google-prompt-card"
      role="dialog"
      aria-label="Quick sign in with Google"
    >
      <div className="google-prompt-header">
        <div className="google-prompt-brand">
          <img src={logo} alt="ExpensePro" className="google-prompt-logo" />
          <span>Sign in to ExpensePro</span>
        </div>
        <button
          type="button"
          className="google-prompt-close"
          onClick={handleDismiss}
          aria-label="Dismiss sign in suggestion"
        >
          <CloseOutlined />
        </button>
      </div>

      <p className="google-prompt-desc">
        Get started in one click with your Google account to track expenses,
        budgets, and bills securely.
      </p>

      <a
        href={`${BASE_URL}/auth/google`}
        className="google-prompt-btn"
      >
        <GoogleIcon />
        <span>Continue with Google</span>
      </a>

      <div className="google-prompt-footer">
        <Link to="/login" onClick={handleDismiss}>
          Sign in with email
        </Link>
        <span className="google-prompt-sep">&bull;</span>
        <Link to="/register" onClick={handleDismiss}>
          Create account
        </Link>
      </div>

      <div className="google-prompt-note">
        <SafetyCertificateOutlined /> By continuing, you agree to our{" "}
        <Link to="/terms-conditions">Terms</Link> &amp;{" "}
        <Link to="/privacy-policy">Privacy</Link>.
      </div>
    </aside>
  );
};

export default GoogleSignInPrompt;
