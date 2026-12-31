import React, { useEffect } from "react";
import Header1 from "./Header1";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  AreaChartOutlined,
  WalletOutlined,
  BellOutlined,
  TeamOutlined,
  FolderOutlined,
  ExportOutlined,
  BulbOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import Footer from "./Footer";
import AboutUs from "../../pages/UserDetails/AboutUs";
import FAQ from "../../pages/FAQ/FAQ";
import ContactUs from "../../pages/UserDetails/ContactUs";
import GoogleSignInPrompt from "../common/GoogleSignInPrompt";
import NewsletterSubscribeCard from "../common/NewsletterSubscribeCard";
import "./Home.css";
import homepageImg from "../../../src/Images/homepage-img.png";

const FEATURES = [
  {
    icon: <AreaChartOutlined />,
    title: "Visual Analytics",
    desc: "Interactive income vs expense trends, donut breakdowns, and savings rate tracking.",
  },
  {
    icon: <WalletOutlined />,
    title: "Smart Budgets",
    desc: "Set monthly or yearly category limits with templates and automated threshold alerts.",
  },
  {
    icon: <BellOutlined />,
    title: "Bill Reminders",
    desc: "Never miss a due date with recurring schedules and automated email reminders.",
  },
  {
    icon: <TeamOutlined />,
    title: "Group Expenses",
    desc: "Split trip, roommate, or family bills equally or custom and settle up with ease.",
  },
  {
    icon: <FolderOutlined />,
    title: "Custom Categories",
    desc: "Create personalized categories with custom icons and colors for income & expenses.",
  },
  {
    icon: <ExportOutlined />,
    title: "Search & Excel Export",
    desc: "Advanced multi-criteria filters, saved searches, and one-click Excel reports.",
  },
  {
    icon: <BulbOutlined />,
    title: "Light & Dark Mode",
    desc: "Comfortable theming across desktop, tablet, and mobile with collapsible sidebar nav.",
  },
  {
    icon: <SafetyCertificateOutlined />,
    title: "Secure Auth",
    desc: "Email/password, Google OAuth, OTP verification, and silent JWT refresh tokens.",
  },
];

const Home = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (localStorage.getItem("user")) {
      navigate("/user");
    }
  }, [navigate]);

  // Smooth scroll to #about or #contact when arriving via hash link (e.g., from /login)
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace("#", "");
    const el = document.getElementById(id);
    if (el) {
      setTimeout(() => {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  }, [location.hash]);

  return (
    <>
      <Header1 />
      <GoogleSignInPrompt />
      <div className="mt-0">
        <div className="home">
          <section id="home" className="hero-section">
            <div className="hero">
              <span className="hero-badge">Personal & Group Finance Platform</span>
              <h2>Take Complete Control of Your Finances</h2>
              <p>
                Track everyday income and expenses, monitor budgets in real time,
                stay ahead of bills, split group expenses, and visualize your money
                with interactive charts — all inside{" "}
                <span className="app-name">ExpensePro</span>.
              </p>
              <div className="buttons">
                <Link to="/register" className="join">
                  Get Started Free
                </Link>
                <Link to="/login" className="learn">
                  Sign In
                </Link>
              </div>
            </div>
            <div className="img">
              <img src={homepageImg} alt="Expense Management Dashboard preview" />
            </div>
          </section>

          <section className="features-section">
            <div className="features-header">
              <h3>Everything You Need to Manage Money</h3>
              <p>Built end-to-end for individuals, students, families, and shared groups.</p>
            </div>
            <div className="features-grid">
              {FEATURES.map((feat, idx) => (
                <div key={idx} className="feature-card">
                  <div className="feature-icon">{feat.icon}</div>
                  <h4>{feat.title}</h4>
                  <p>{feat.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Embedded About Section */}
          <section id="about" className="home-embedded-section">
            <AboutUs embedded />
          </section>

          {/* Compact 6-item FAQ Teaser */}
          <section id="faq" className="home-embedded-section">
            <FAQ embedded />
          </section>

          {/* Embedded Contact Section */}
          <section id="contact" className="home-embedded-section">
            <ContactUs embedded />
          </section>

          {/* Public Announcement / Newsletter Subscribe */}
          <NewsletterSubscribeCard source="LANDING_PAGE" />

          {/* Bottom Call-To-Action Banner */}
          <section className="bottom-cta-section">
            <div className="bottom-cta-card">
              <h3>Ready to Take Control of Your Finances?</h3>
              <p>
                Join ExpensePro today to track daily transactions, manage budgets,
                stay ahead of bills, and split group expenses effortlessly.
              </p>
              <div className="buttons bottom-cta-buttons">
                <Link to="/register" className="join">
                  Get Started Free
                </Link>
                <Link to="/login" className="learn">
                  Sign In
                </Link>
              </div>
              <div className="bottom-cta-trust">
                <span>✓ Free to get started</span>
                <span>✓ No bank credentials required</span>
                <span>✓ Export to Excel anytime</span>
              </div>
            </div>
          </section>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default Home;
