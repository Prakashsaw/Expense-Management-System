import React, { useState, useEffect } from "react";
import { Alert, Button, message } from "antd";
import {
  HomeOutlined,
  MailOutlined,
  PhoneOutlined,
  SendOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import PublicOrAuthLayout from "../../components/Layout/PublicOrAuthLayout";
import { getResponseError } from "../../utils/getResponseError";
import { BASE_URL } from "../../utils/baseURL";
import "./ContactUs.css";

const ContactUs = ({ embedded = false }) => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [messageSendingError, setMessageSendingError] = useState(null);
  const [responseMessage, setResponseMessage] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const navigate = useNavigate();

  // Pre-fill name & email when user is signed in
  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem("user"));
      if (user && typeof user === "object") {
        setIsLoggedIn(true);
        setFormData((prev) => ({
          ...prev,
          name: prev.name || user.name || "",
          email: prev.email || user.email || "",
        }));
      }
    } catch {
      setIsLoggedIn(false);
    }
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (messageSendingError) setMessageSendingError(null);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    try {
      setResponseMessage(null);
      setMessageSendingError(null);

      const trimmedName = formData.name.trim();
      const trimmedEmail = formData.email.trim();
      const trimmedMessage = formData.message.trim();

      if (!trimmedName || !trimmedEmail || !trimmedMessage) {
        setMessageSendingError("All fields are required.");
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
        setMessageSendingError("Please enter a valid email address.");
        return;
      }

      setLoading(true);
      await axios.post(`${BASE_URL}/api/v1/user-information/contact-us`, {
        name: trimmedName,
        email: trimmedEmail,
        message: trimmedMessage,
      });

      setLoading(false);
      setResponseMessage(
        "Message sent successfully! We will reach out to you soon."
      );
      message.success("Message sent successfully!");
      setFormData((prev) => ({ ...prev, message: "" }));

      if (!isLoggedIn && !embedded) {
        setTimeout(() => {
          navigate("/");
        }, 2000);
      }
    } catch (error) {
      setLoading(false);
      setResponseMessage(null);
      setMessageSendingError(getResponseError(error));
      message.error("Something went wrong while sending your message.");
    }
  };

  const cardContent = (
    <div className={`contact-card ${embedded ? "contact-embedded-card" : ""}`}>
      {/* Left Info Panel */}
          <aside className="contact-info-panel">
            <div>
              <span className="contact-eyebrow">Support &amp; Feedback</span>
              <h2 className="contact-info-heading">Let&rsquo;s get in touch</h2>
              <p className="contact-info-sub">
                Have a question, feature idea, or need help with your account?
                Send us a note and our team will respond promptly.
              </p>
            </div>

            <div className="contact-info-items">
              <div className="contact-info-row">
                <span className="contact-info-icon">
                  <HomeOutlined />
                </span>
                <div>
                  <div className="contact-info-label">Office Address</div>
                  <div className="contact-info-value">
                    Prakash &amp; Company Pvt. Ltd, BCIT Park, Bangalore, Karnataka, India 560064
                  </div>
                </div>
              </div>

              <div className="contact-info-row">
                <span className="contact-info-icon">
                  <PhoneOutlined />
                </span>
                <div>
                  <div className="contact-info-label">Phone</div>
                  <a href="tel:+918873323323" className="contact-info-link">
                    +91 8873323323
                  </a>
                </div>
              </div>

              <div className="contact-info-row">
                <span className="contact-info-icon">
                  <MailOutlined />
                </span>
                <div>
                  <div className="contact-info-label">Email</div>
                  <div className="contact-email-stack">
                    <a
                      href="mailto:info.prakash.company@gmail.com"
                      className="contact-info-link"
                    >
                      info.prakash.company@gmail.com
                    </a>
                    <a
                      href="mailto:prakash8873saw@gmail.com"
                      className="contact-info-link"
                    >
                      prakash8873saw@gmail.com
                    </a>
                  </div>
                </div>
              </div>

              <div className="contact-info-row">
                <span className="contact-info-icon">
                  <ClockCircleOutlined />
                </span>
                <div>
                  <div className="contact-info-label">Response Time</div>
                  <div className="contact-info-value">
                    Typically within 24 business hours (Mon &ndash; Sat)
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Form Panel */}
          <section className="contact-form-panel">
            <div className="contact-form-header">
              <h1>Send Us a Message</h1>
              <p>
                Fill out the form below and we&rsquo;ll get back to you as soon as possible.
              </p>
            </div>

            <form onSubmit={handleFormSubmit} className="contact-modern-form" noValidate>
              <div className="contact-grid-2">
                <div className="contact-field">
                  <label htmlFor="contact-name">Full Name</label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    placeholder="Enter your name"
                    value={formData.name}
                    onChange={handleChange}
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="contact-email">Email Address</label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    value={formData.email}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="contact-field">
                <label htmlFor="contact-message">Message</label>
                <textarea
                  id="contact-message"
                  name="message"
                  rows={5}
                  placeholder="Tell us how we can help you..."
                  value={formData.message}
                  onChange={handleChange}
                  maxLength={1000}
                />
                <span className="contact-char-count">
                  {formData.message.length}/1000
                </span>
              </div>

              {messageSendingError && (
                <Alert
                  message={messageSendingError}
                  type="error"
                  showIcon
                  style={{ borderRadius: 10 }}
                />
              )}

              {responseMessage && (
                <Alert
                  message={responseMessage}
                  type="success"
                  showIcon
                  style={{ borderRadius: 10 }}
                />
              )}

              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                icon={<SendOutlined />}
                className="contact-submit-btn"
              >
                {loading ? "Sending..." : "Send Message"}
              </Button>
            </form>
          </section>
    </div>
  );

  if (embedded) {
    return cardContent;
  }

  return (
    <PublicOrAuthLayout>
      <div className="contact-page-shell">{cardContent}</div>
    </PublicOrAuthLayout>
  );
};

export default ContactUs;
