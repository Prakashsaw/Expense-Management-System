import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Modal, Button, Alert, message } from "antd";
import { ExclamationCircleOutlined, LogoutOutlined, ArrowRightOutlined, PauseCircleOutlined } from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import Footer from "./Footer";
import Header from "./Header";
import Sidebar from "./Sidebar";
import CommandPalette from "../common/CommandPalette";
import AskExpenseProDrawer, { AskExpenseProFab } from "../common/AskExpenseProDrawer";
import "./Layout.css";

const BREADCRUMB_ROUTES = [
  { match: "/user/transactions", label: "Transactions" },
  { match: "/user/analytics", label: "Analytics" },
  { match: "/user/accounts", label: "Accounts & Net Worth" },
  { match: "/user/investments", label: "Mutual Funds & SIPs" },
  { match: "/user/debt-planner", label: "Debt & EMI Planner" },
  { match: "/user/budgets", label: "Budgets" },
  { match: "/user/goals", label: "Savings Goals" },
  { match: "/user/recurring", label: "Recurring & Subscriptions" },
  { match: "/user/insights", label: "Smart Audit & Forecasts" },
  { match: "/user/bills", label: "Bill Reminders" },
  { match: "/user/categories", label: "Categories" },
  { match: "/user/groups/", label: "Group Details", parent: { label: "Group Expenses", to: "/user/groups" } },
  { match: "/user/groups", label: "Group Expenses" },
  { match: "/user/user-profile", label: "My Profile" },
  { match: "/user/change-password", label: "Change Password" },
  { match: "/contact-us", label: "Contact Us" },
  { match: "/about-us", label: "About Us" },
  { match: "/faq", label: "FAQ" },
  { match: "/terms-conditions", label: "Terms & Conditions" },
  { match: "/privacy-policy", label: "Privacy Policy" },
  { match: "/user", label: "Dashboard" },
];

const buildBreadcrumbs = (pathname) => {
  const isUserRoute = pathname === "/user" || pathname.startsWith("/user/");
  const rootCrumb = isUserRoute
    ? { label: "User", to: "/user" }
    : { label: "Home", to: "/" };

  const matched = BREADCRUMB_ROUTES.find((item) => {
    if (item.match === "/user") return pathname === "/user" || pathname === "/user/";
    if (item.match.endsWith("/")) return pathname.startsWith(item.match) && pathname.length > item.match.length;
    return pathname === item.match || pathname.startsWith(`${item.match}/`);
  });

  if (!matched) {
    return [rootCrumb, { label: "Dashboard" }];
  }

  const trail = [rootCrumb];
  if (matched.parent) {
    trail.push(matched.parent);
  }
  trail.push({ label: matched.label });
  return trail;
};

/**
 * Main authenticated application shell with collapsible Sidebar + TopBar
 */
const Layout = ({ children, className = "" }) => {
  const [user, setUser] = useState(null);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("sidebarCollapsed") === "true";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLogoutModalVisible, setIsLogoutModalVisible] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [askAiOpen, setAskAiOpen] = useState(false);
  const [featureFlags, setFeatureFlags] = useState({
    allowNewRegistrations: true,
    maintenanceMode: false,
    maintenanceBannerText: "",
    enableGroupExpenses: true,
    enableMfTracker: true,
    enableWebPush: true,
  });
  const navigate = useNavigate();
  const location = useLocation();
  const breadcrumbs = useMemo(() => buildBreadcrumbs(location.pathname), [location.pathname]);

  const fetchPublicFlags = useCallback(async () => {
    try {
      const { data } = await axios.get(`${BASE_URL}/api/v1/config/public-flags`);
      if (data?.flags) {
        setFeatureFlags((prev) => ({ ...prev, ...data.flags }));
      }
    } catch {
      // Keep current/default flags silently on transient network error
    }
  }, []);

  // Load runtime feature flags on mount, route switch, and tab refocus
  useEffect(() => {
    fetchPublicFlags();
  }, [fetchPublicFlags, location.pathname]);

  useEffect(() => {
    const onFocus = () => fetchPublicFlags();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fetchPublicFlags]);

  const disabledModuleMeta = useMemo(() => {
    if (
      featureFlags.enableGroupExpenses === false &&
      location.pathname.startsWith("/user/groups")
    ) {
      return {
        title: "Group Expenses Temporarily Paused",
        description:
          "Group Expenses & UPI Settle-Up has been temporarily paused by the administrator for maintenance or updates. Your existing groups and balances are completely safe.",
      };
    }
    if (
      featureFlags.enableMfTracker === false &&
      location.pathname.startsWith("/user/investments")
    ) {
      return {
        title: "Mutual Funds & SIP Tracker Temporarily Paused",
        description:
          "The live Mutual Fund NAV tracker has been temporarily paused by the administrator. Your saved holdings are completely safe.",
      };
    }
    return null;
  }, [featureFlags.enableGroupExpenses, featureFlags.enableMfTracker, location.pathname]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const handleShortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        setCmdkOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  // Global custom event so Command Palette / pages can open Ask ExpensePro anywhere
  useEffect(() => {
    const openAsk = () => setAskAiOpen(true);
    window.addEventListener("expensepro:open-ask-ai", openAsk);
    return () => window.removeEventListener("expensepro:open-ask-ai", openAsk);
  }, []);

  useEffect(() => {
    try {
      const storedUser = JSON.parse(localStorage.getItem("user"));
      if (storedUser) {
        setUser(storedUser);
      }
    } catch {
      setUser(null);
    }
  }, []);

  // Lock background page scroll while mobile sidebar drawer is open
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sidebarCollapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const confirmLogout = () => {
    localStorage.removeItem("user");
    setIsLogoutModalVisible(false);
    message.success("Logged out successfully");
    navigate("/");
  };

  return (
    <div
      className={`layout-wrapper ${collapsed ? "sidebar-collapsed" : ""} ${className}`}
    >
      <div className="layout-shell">
        <Sidebar
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          user={user}
          onLogoutClick={() => {
            setMobileOpen(false);
            setIsLogoutModalVisible(true);
          }}
          onOpenCommandPalette={() => {
            setMobileOpen(false);
            setCmdkOpen(true);
          }}
        />

        <div className="layout-main">
          <Header
            user={user}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapse}
            onOpenMobile={() => setMobileOpen(true)}
            onLogoutClick={() => setIsLogoutModalVisible(true)}
            onOpenCommandPalette={() => setCmdkOpen(true)}
          />
          <main className="layout-content">
            <nav className="layout-breadcrumb" aria-label="Breadcrumb">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 && (
                      <ArrowRightOutlined
                        className="layout-breadcrumb-sep"
                        aria-hidden="true"
                      />
                    )}
                    {isLast || !crumb.to ? (
                      <span
                        className="layout-breadcrumb-current"
                        aria-current={isLast ? "page" : undefined}
                      >
                        {crumb.label}
                      </span>
                    ) : (
                      <Link to={crumb.to} className="layout-breadcrumb-link">
                        {crumb.label}
                      </Link>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
            {featureFlags.maintenanceMode && (
              <Alert
                type="warning"
                showIcon
                banner
                style={{
                  borderRadius: 12,
                  marginBottom: 14,
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                }}
                message={
                  featureFlags.maintenanceBannerText?.trim() ||
                  "Scheduled maintenance is in progress. Some features may be temporarily unavailable."
                }
              />
            )}
            {disabledModuleMeta ? (
              <div
                style={{
                  maxWidth: 560,
                  margin: "48px auto",
                  padding: "32px 28px",
                  borderRadius: 18,
                  border: "1px solid var(--gray-200, #e2e8f0)",
                  background: "var(--bg-primary, #ffffff)",
                  textAlign: "center",
                  boxShadow: "var(--shadow-sm)",
                }}
              >
                <PauseCircleOutlined
                  style={{ fontSize: 44, color: "#f59e0b", marginBottom: 14 }}
                />
                <h2 style={{ margin: "0 0 8px", color: "var(--text-primary)" }}>
                  {disabledModuleMeta.title}
                </h2>
                <p
                  style={{
                    margin: "0 0 20px",
                    color: "var(--text-secondary)",
                    fontSize: "0.92rem",
                    lineHeight: 1.55,
                  }}
                >
                  {disabledModuleMeta.description}
                </p>
                <Button type="primary" onClick={() => navigate("/user")}>
                  Back to Dashboard
                </Button>
              </div>
            ) : (
              children
            )}
          </main>
        </div>
      </div>

      <Footer />
      <CommandPalette open={cmdkOpen} onClose={() => setCmdkOpen(false)} />
      {location.pathname.startsWith("/user") && (
        <>
          <AskExpenseProFab onClick={() => setAskAiOpen(true)} />
          <AskExpenseProDrawer open={askAiOpen} onClose={() => setAskAiOpen(false)} />
        </>
      )}

      {/* Logout Confirmation Modal */}
      <Modal
        title={
          <span style={{ color: "#ef4444", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <ExclamationCircleOutlined />
            Confirm Logout
          </span>
        }
        open={isLogoutModalVisible}
        onCancel={() => setIsLogoutModalVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setIsLogoutModalVisible(false)}>
            Cancel
          </Button>,
          <Button
            key="logout"
            type="primary"
            danger
            icon={<LogoutOutlined />}
            onClick={confirmLogout}
          >
            Logout
          </Button>,
        ]}
        width={460}
        zIndex={1100}
        className="logout-confirmation-modal"
      >
        <p style={{ fontSize: "15px", margin: "8px 0 0", color: "var(--text-primary)" }}>
          Are you sure you want to logout from the Expense Management System?
        </p>
      </Modal>
    </div>
  );
};

export default Layout;
