import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  MailOutlined,
  PhoneOutlined,
  EnvironmentOutlined,
  SafetyCertificateOutlined,
  ArrowUpOutlined,
  ExportOutlined,
  LinkedinOutlined,
  GithubOutlined,
  FacebookOutlined,
  InstagramOutlined,
  TwitterOutlined,
} from "@ant-design/icons";
import logo from "../../Images/logo.png";
import "./Footer.css";

const hasUserSession = () => {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && typeof parsed === "object");
  } catch {
    return false;
  }
};

const Footer = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(hasUserSession);

  useEffect(() => {
    const syncAuth = () => setIsLoggedIn(hasUserSession());
    syncAuth();
    window.addEventListener("storage", syncAuth);
    return () => window.removeEventListener("storage", syncAuth);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    if (document.documentElement) {
      document.documentElement.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    }
    if (document.body) {
      document.body.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    }
    const rootEl = document.getElementById("root");
    if (rootEl) {
      rootEl.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    }
  };

  const currentYear = new Date().getFullYear();

  return (
    <footer className="app-footer" aria-label="Site footer">
      <div className="app-footer-inner">
        <div className="app-footer-grid">
          {/* Column 1: Brand */}
          <div className="footer-col footer-brand-col">
            <Link to={isLoggedIn ? "/user" : "/"} className="footer-brand-link">
              <img src={logo} alt="ExpensePro Logo" className="footer-logo" />
              <div className="footer-brand-text">
                <span className="footer-brand-name">ExpensePro</span>
                <span className="footer-brand-sub">Expense Management System</span>
              </div>
            </Link>
            <p className="footer-description">
              Smart personal and group finance tracking with real-time budgets,
              automated bill reminders, interactive analytics, and one-click Excel exports.
            </p>
            <span className="footer-security-pill">
              <SafetyCertificateOutlined /> Secured with Bcrypt &amp; JWT
            </span>
          </div>

          {/* Column 2: Auth-Aware Navigation */}
          <div className="footer-col">
            <h4 className="footer-heading">
              {isLoggedIn ? "Workspace" : "Quick Links"}
            </h4>
            <ul className="footer-links">
              {isLoggedIn ? (
                <>
                  <li><Link to="/user">Dashboard</Link></li>
                  <li><Link to="/user/transactions">Transactions</Link></li>
                  <li><Link to="/user/analytics">Analytics</Link></li>
                  <li><Link to="/user/budgets">Budgets</Link></li>
                  <li><Link to="/user/bills">Bill Reminders</Link></li>
                  <li><Link to="/user/groups">Group Expenses</Link></li>
                </>
              ) : (
                <>
                  <li><Link to="/">Home</Link></li>
                  <li><Link to="/about-us">About Us</Link></li>
                  <li><Link to="/register">Get Started Free</Link></li>
                  <li><Link to="/login">Sign In</Link></li>
                  <li><Link to="/admin/login">Admin Portal</Link></li>
                  <li><Link to="/admin/request-access">Request Admin Access</Link></li>
                </>
              )}
            </ul>
          </div>

          {/* Column 3: Support & Legal */}
          <div className="footer-col">
            <h4 className="footer-heading">Support &amp; Legal</h4>
            <ul className="footer-links">
              <li><Link to="/faq">FAQ</Link></li>
              <li><Link to="/contact-us">Contact Us</Link></li>
              <li><Link to="/terms-conditions">Terms &amp; Conditions</Link></li>
              <li><Link to="/privacy-policy">Privacy Policy</Link></li>
              {isLoggedIn && (
                <>
                  <li><Link to="/user/categories">Manage Categories</Link></li>
                  <li><Link to="/user/user-profile">My Profile</Link></li>
                </>
              )}
            </ul>
          </div>

          {/* Column 4: Socials */}
          <div className="footer-col">
            <h4 className="footer-heading">Socials</h4>
            <ul className="footer-links footer-socials-list">
              <li>
                <a
                  href="https://www.linkedin.com/in/prakash-saw-5b1215220/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                >
                  <LinkedinOutlined className="footer-social-icon" /> LinkedIn
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/Prakashsaw"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub"
                >
                  <GithubOutlined className="footer-social-icon" /> GitHub
                </a>
              </li>
              <li>
                <a
                  href="https://www.facebook.com/prakash.saw.217206/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                >
                  <FacebookOutlined className="footer-social-icon" /> Facebook
                </a>
              </li>
              <li>
                <a
                  href="https://www.instagram.com/_prakash8873/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                >
                  <InstagramOutlined className="footer-social-icon" /> Instagram
                </a>
              </li>
              <li>
                <a
                  href="https://x.com/prakash_saw1"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X (Twitter)"
                >
                  <TwitterOutlined className="footer-social-icon" /> X (Twitter)
                </a>
              </li>
              <li>
                <a
                  href="https://prakashsaw.netlify.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-external-link"
                >
                  <ExportOutlined className="footer-social-icon" /> About Creator
                </a>
              </li>
            </ul>
          </div>

          {/* Column 5: Contact Info */}
          <div className="footer-col">
            <h4 className="footer-heading">Contact</h4>
            <ul className="footer-contact-list">
              <li>
                <MailOutlined className="footer-contact-icon" />
                <a href="mailto:info.prakash.company@gmail.com">
                  info.prakash.company@gmail.com
                </a>
              </li>
              <li>
                <PhoneOutlined className="footer-contact-icon" />
                <a href="tel:+918873323323">+91 8873323323</a>
              </li>
              <li>
                <EnvironmentOutlined className="footer-contact-icon" />
                <span>BCIT Park, Bangalore, Karnataka, India 560064</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Full-Width Bottom Copyright Strip */}
      <div className="app-footer-bottom-bar">
        <div className="app-footer-bottom">
          <p className="footer-copyright">
            &copy; 2023&ndash;{currentYear} Prakash &amp; Company Pvt Ltd. All rights reserved.
          </p>
          <div className="footer-bottom-right">
            <Link to="/terms-conditions">Terms</Link>
            <span className="footer-dot" aria-hidden="true">&bull;</span>
            <Link to="/privacy-policy">Privacy</Link>
            <span className="footer-dot" aria-hidden="true">&bull;</span>
            <button
              type="button"
              className="footer-top-btn"
              onClick={scrollToTop}
              aria-label="Scroll back to top"
            >
              <ArrowUpOutlined /> Top
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
