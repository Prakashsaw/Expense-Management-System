import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Dropdown } from "antd";
import {
  MenuOutlined,
  CloseOutlined,
  HomeOutlined,
  SafetyCertificateOutlined,
  DashboardOutlined,
  LoginOutlined,
  UserAddOutlined,
  DownOutlined,
  InfoCircleOutlined,
  MailOutlined,
} from "@ant-design/icons";
import "../../styles/HomeHeader.css";
import logo from "../../../src/Images/logo.png";
import ThemeToggle from "../common/ThemeToggle";

const Header1 = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const user = localStorage.getItem("user");
    setIsLoggedIn(!!user);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };

    const handleResize = () => {
      if (window.innerWidth > 991) setMobileMenuOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileMenuOpen]);

  const closeMenu = () => setMobileMenuOpen(false);
  const isActive = (path) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const adminMenuItems = [
    {
      key: "admin-login",
      icon: <DashboardOutlined />,
      label: <Link to="/admin/login">Admin Dashboard</Link>,
    },
    {
      key: "admin-request",
      icon: <SafetyCertificateOutlined />,
      label: <Link to="/admin/request-access">Request Admin Access</Link>,
    },
  ];

  return (
    <>
      {mobileMenuOpen && (
        <div
          className="header1-backdrop"
          onClick={closeMenu}
          aria-hidden="true"
        />
      )}

      <header className="header1-modern">
        <div className="header1-inner">
          {/* Unified Brand Wordmark */}
          <Link className="header1-brand" to="/" onClick={closeMenu}>
            <img src={logo} alt="ExpensePro logo" className="header1-logo" />
            <div className="header1-brand-copy">
              <span className="header1-brand-name">ExpensePro</span>
              <span className="header1-brand-tag">Expense Manager</span>
            </div>
          </Link>

          {/* Desktop Navigation — Clean Minimal Links + Single Primary CTA */}
          <nav className="header1-desktop-nav" aria-label="Primary navigation">
            <div className="header1-nav-links">
              <Link
                to="/"
                className={`header1-link ${isActive("/") ? "active" : ""}`}
              >
                Home
              </Link>
              <Link
                to="/about-us"
                className={`header1-link ${isActive("/about-us") ? "active" : ""}`}
              >
                About
              </Link>
              <Link
                to="/contact-us"
                className={`header1-link ${isActive("/contact-us") ? "active" : ""}`}
              >
                Contact
              </Link>
              {!isLoggedIn && (
                <Dropdown
                  menu={{ items: adminMenuItems }}
                  trigger={["click"]}
                  placement="bottomRight"
                >
                  <button
                    type="button"
                    className={`header1-link header1-dropdown-trigger ${
                      isActive("/admin") ? "active" : ""
                    }`}
                  >
                    Admin <DownOutlined style={{ fontSize: 10 }} />
                  </button>
                </Dropdown>
              )}
            </div>

            <span className="header1-divider" aria-hidden="true" />

            <div className="header1-actions">
              <div className="header1-theme-wrap">
                <ThemeToggle />
              </div>

              {!isLoggedIn ? (
                <>
                  <Link to="/login" className="header1-login-link">
                    Log in
                  </Link>
                  <Link to="/register" className="header1-cta-btn">
                    Get Started
                  </Link>
                </>
              ) : (
                <Link to="/user" className="header1-cta-btn">
                  <DashboardOutlined /> Dashboard
                </Link>
              )}
            </div>
          </nav>

          {/* Mobile Controls */}
          <div className="header1-mobile-controls">
            <div className="header1-theme-wrap">
              <ThemeToggle />
            </div>
            <button
              type="button"
              className="header1-hamburger-btn"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <CloseOutlined /> : <MenuOutlined />}
            </button>
          </div>
        </div>
      </header>

      {/* Modern Mobile Slide-Down Drawer */}
      <div
        className={`header1-mobile-menu ${mobileMenuOpen ? "open" : ""}`}
        aria-hidden={!mobileMenuOpen}
      >
        <div className="header1-mobile-links">
          <Link
            to="/"
            className={`header1-mobile-link ${isActive("/") ? "active" : ""}`}
            onClick={closeMenu}
          >
            <HomeOutlined />
            <span>Home</span>
          </Link>
          <Link
            to="/about-us"
            className={`header1-mobile-link ${isActive("/about-us") ? "active" : ""}`}
            onClick={closeMenu}
          >
            <InfoCircleOutlined />
            <span>About</span>
          </Link>
          <Link
            to="/contact-us"
            className={`header1-mobile-link ${isActive("/contact-us") ? "active" : ""}`}
            onClick={closeMenu}
          >
            <MailOutlined />
            <span>Contact</span>
          </Link>

          {!isLoggedIn ? (
            <>
              <div className="header1-mobile-section-label">Administration</div>
              <Link
                to="/admin/login"
                className={`header1-mobile-link ${isActive("/admin/login") ? "active" : ""}`}
                onClick={closeMenu}
              >
                <DashboardOutlined />
                <span>Admin Dashboard</span>
              </Link>
              <Link
                to="/admin/request-access"
                className={`header1-mobile-link ${
                  isActive("/admin/request-access") ? "active" : ""
                }`}
                onClick={closeMenu}
              >
                <SafetyCertificateOutlined />
                <span>Request Admin Access</span>
              </Link>

              <div className="header1-mobile-divider" />

              <div className="header1-mobile-cta-row">
                <Link to="/login" className="header1-mobile-cta secondary" onClick={closeMenu}>
                  <LoginOutlined />
                  <span>Log in</span>
                </Link>
                <Link to="/register" className="header1-mobile-cta primary" onClick={closeMenu}>
                  <UserAddOutlined />
                  <span>Get Started</span>
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="header1-mobile-divider" />
              <Link to="/user" className="header1-mobile-cta primary" onClick={closeMenu}>
                <DashboardOutlined />
                <span>Go to Dashboard</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default Header1;
