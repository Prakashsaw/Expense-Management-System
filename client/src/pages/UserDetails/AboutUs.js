import React from "react";
import { Link } from "react-router-dom";
import {
  SwapOutlined,
  WalletOutlined,
  TrophyOutlined,
  BellOutlined,
  TeamOutlined,
  AreaChartOutlined,
  SafetyCertificateOutlined,
  EnvironmentOutlined,
  MailOutlined,
  ArrowRightOutlined,
  BankOutlined,
  RocketOutlined,
} from "@ant-design/icons";
import PublicOrAuthLayout from "../../components/Layout/PublicOrAuthLayout";
import "./AboutUs.css";

const FEATURES = [
  {
    icon: SwapOutlined,
    title: "Smart Transaction Ledger",
    desc: "Record, filter, search, and bulk-import income and expenses with clean Excel and printable PDF exports.",
  },
  {
    icon: WalletOutlined,
    title: "Budgets & Spend Alerts",
    desc: "Set monthly or category budgets with real-time progress bars and proactive threshold warnings.",
  },
  {
    icon: TrophyOutlined,
    title: "Savings Goals",
    desc: "Track financial milestones, allocate funds over time, and monitor completion progress visually.",
  },
  {
    icon: BellOutlined,
    title: "Automated Bill Reminders",
    desc: "Never miss a recurring payment with scheduled email reminders at 7 days, 1 day, and due date.",
  },
  {
    icon: TeamOutlined,
    title: "Group Expense Splitting",
    desc: "Split trip, roommate, or family expenses fairly with transparent balances and settlement tracking.",
  },
  {
    icon: AreaChartOutlined,
    title: "Interactive Analytics",
    desc: "Visualize cashflow trends, category breakdowns, and savings rates with responsive charts.",
  },
];

const AboutUs = ({ embedded = false }) => {
  const isLoggedIn = Boolean(localStorage.getItem("user"));

  const content = (
    <div className={`about-container ${embedded ? "about-embedded" : ""}`}>
      {/* Hero Section */}
      <section className="about-hero">
            <span className="about-eyebrow">
              <SafetyCertificateOutlined /> About ExpensePro
            </span>
            <h1 className="about-hero-title">
              Clarity and control for every rupee you earn and spend.
            </h1>
            <p className="about-hero-lead">
              Built by <strong>Prakash &amp; Company Pvt. Ltd</strong> in Bangalore,
              ExpensePro brings personal budgeting, automated bill reminders, group
              expense splitting, and analytics together inside one secure workspace.
            </p>

            <div className="about-trust-row">
              <div className="about-trust-pill">
                <strong>2023</strong>
                <span>Founded in Bangalore</span>
              </div>
              <div className="about-trust-pill">
                <strong>Bcrypt + JWT</strong>
                <span>End-to-End Auth Security</span>
              </div>
              <div className="about-trust-pill">
                <strong>DPDP 2023</strong>
                <span>Privacy-First Architecture</span>
              </div>
            </div>
          </section>

          {/* Company & Mission 2-Column Cards */}
          <section className="about-story-grid">
            <div className="about-surface-card">
              <div className="about-card-icon">
                <BankOutlined />
              </div>
              <h2>Our Company</h2>
              <p>
                Prakash &amp; Company Pvt. Ltd is a technology company focused on
                building reliable, accessible financial tools for individuals,
                families, and teams. Based in Bangalore, Karnataka, we design
                software that removes the guesswork from everyday money management.
              </p>
            </div>

            <div className="about-surface-card">
              <div className="about-card-icon emerald">
                <RocketOutlined />
              </div>
              <h2>Our Mission</h2>
              <p>
                We believe strong financial habits start with visibility. Our
                mission is to deliver a fast, distraction-free platform where
                anyone can track spending, plan budgets, save toward goals, and
                make smarter decisions without spreadsheets or clutter.
              </p>
            </div>
          </section>

          {/* Key Features Grid */}
          <section className="about-features-section">
            <div className="about-section-head">
              <h2>Everything you need in one workspace</h2>
              <p>Designed around real personal and shared household workflows.</p>
            </div>
            <div className="about-features-grid">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="about-feature-card">
                    <div className="about-feature-icon">
                      <Icon />
                    </div>
                    <h3>{feat.title}</h3>
                    <p>{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bottom Contact & CTA Banner (hidden when embedded on Home which already has Contact + CTA) */}
          {!embedded && (
            <section className="about-cta-banner">
              <div className="about-cta-info">
                <h2>Get in touch with our team</h2>
                <p>
                  <EnvironmentOutlined /> BCIT Park, Bangalore, Karnataka, India 560064
                </p>
                <p>
                  <MailOutlined />{" "}
                  <a href="mailto:info.prakash.company@gmail.com">
                    info.prakash.company@gmail.com
                  </a>
                </p>
              </div>
              <div className="about-cta-actions">
                <Link to="/contact-us" className="about-btn secondary">
                  Contact Us
                </Link>
                <Link
                  to={isLoggedIn ? "/user" : "/register"}
                  className="about-btn primary"
                >
                  {isLoggedIn ? "Go to Dashboard" : "Get Started Free"}{" "}
                  <ArrowRightOutlined />
                </Link>
              </div>
            </section>
          )}
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <PublicOrAuthLayout>
      <div className="about-page-shell">{content}</div>
    </PublicOrAuthLayout>
  );
};

export default AboutUs;
