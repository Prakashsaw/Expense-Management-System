import React, { useState } from "react";
import axios from "axios";
import {
  MailOutlined,
  BellOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import { BASE_URL } from "../../utils/baseURL";
import "./NewsletterSubscribeCard.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const NewsletterSubscribeCard = ({ source = "LANDING_PAGE" }) => {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // invisible honeypot for bots
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: "success" | "error", text }

  const trimmed = email.trim();
  const isValid = EMAIL_RE.test(trimmed);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValid || submitting) {
      setFeedback({ type: "error", text: "Please enter a valid email address." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const { data } = await axios.post(`${BASE_URL}/api/v1/newsletter/subscribe`, {
        email: trimmed,
        website,
        source,
      });
      if (data?.status === "success") {
        setFeedback({
          type: "success",
          text: data.message || "You're subscribed! Check your inbox for confirmation.",
        });
        if (!data.alreadySubscribed) setEmail("");
      } else {
        setFeedback({
          type: "error",
          text: data?.message || "Could not subscribe right now. Please try again.",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err?.response?.data?.message ||
          "Could not subscribe right now. Please try again shortly.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="nl-section" id="subscribe" aria-label="Subscribe to ExpensePro updates">
      <div className="nl-card">
        <div>
          <span className="nl-badge">
            <BellOutlined /> Product Updates
          </span>
          <h3 className="nl-title">Stay Updated with ExpensePro</h3>
          <p className="nl-desc">
            Just exploring? Subscribe with your email to get notified when we ship
            new AI features, smart finance tools, and major releases — no account required.
          </p>
        </div>

        <div className="nl-form-wrap">
          <form className="nl-form" onSubmit={handleSubmit} noValidate>
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              className="nl-hp"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              aria-hidden="true"
            />
            <div className="nl-input-group">
              <MailOutlined className="nl-input-icon" />
              <input
                type="email"
                className="nl-input"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                maxLength={160}
                autoComplete="email"
                aria-label="Email address for ExpensePro updates"
              />
            </div>
            <button
              type="submit"
              className="nl-submit-btn"
              disabled={!isValid || submitting}
            >
              {submitting ? <LoadingOutlined /> : <BellOutlined />}
              {submitting ? "Subscribing..." : "Subscribe"}
            </button>
          </form>

          {feedback && (
            <div className={`nl-feedback ${feedback.type}`} role="status">
              {feedback.type === "success" ? (
                <CheckCircleOutlined />
              ) : (
                <ExclamationCircleOutlined />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="nl-trust">
            <span>✓ Zero spam</span>
            <span>✓ Confirmation email sent</span>
            <span>✓ 1-click unsubscribe anytime</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default NewsletterSubscribeCard;
