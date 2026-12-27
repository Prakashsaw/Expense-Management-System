import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
  const [activeSection, setActiveSection] = useState("home");
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const user = localStorage.getItem("user");
    setIsLoggedIn(!!user);
  }, []);

  // Track visible section on "/" landing page so navbar highlights Home / About / Contact on scroll
  useEffect(() => {
    if (location.pathname !== "/") return;
    const ids = ["home", "about", "contact"];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    if (!elements.length || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { threshold: [0.25, 0.5], rootMargin: "-72px 0px -30% 0px" }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [location.pathname]);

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
  const isActive = (path) => {
    if (location.pathname === "/") {
      if (path === "/") return activeSection === "home";
      if (path === "/about-us") return activeSection === "about";
      if (path === "/contact-us") return activeSection === "contact";
    }
    return path === "/"
      ? location.pathname === "/"
      : location.pathname.startsWith(path);
  };

  const handleSectionNav = (e, sectionId, fallbackRoute) => {
    closeMenu();
    if (!isLoggedIn && (sectionId === "about" || sectionId === "contact" || sectionId === "home")) {
      if (location.pathname === "/") {
        e.preventDefault();
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          setActiveSection(sectionId);
        } else if (sectionId === "home") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else if (sectionId !== "home") {
        e.preventDefault();
        navigate(`/#${sectionId}`);
      }
      return;
    }
    // Logged-in users keep standalone Sidebar-backed routes
    if (fallbackRoute && location.pathname !== fallbackRoute) {
      e.preventDefault();
      navigate(fallbackRoute);
    }
  };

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
                onClick={(e) => handleSectionNav(e, "home", "/")}
                className={`header1-link ${isActive("/") ? "active" : ""}`}
              >
                Home
              </Link>
              <Link
                to="/about-us"
                onClick={(e) => handleSectionNav(e, "about", "/about-us")}
                className={`header1-link ${isActive("/about-us") ? "active" : ""}`}
              >
                About
              </Link>
              <Link
                to="/contact-us"
                onClick={(e) => handleSectionNav(e, "contact", "/contact-us")}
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
            onClick={(e) => handleSectionNav(e, "home", "/")}
          >
            <HomeOutlined />
            <span>Home</span>
          </Link>
          <Link
            to="/about-us"
            className={`header1-mobile-link ${isActive("/about-us") ? "active" : ""}`}
            onClick={(e) => handleSectionNav(e, "about", "/about-us")}
          >
            <InfoCircleOutlined />
            <span>About</span>
          </Link>
          <Link
            to="/contact-us"
            className={`header1-mobile-link ${isActive("/contact-us") ? "active" : ""}`}
            onClick={(e) => handleSectionNav(e, "contact", "/contact-us")}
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
