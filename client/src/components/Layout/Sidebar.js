import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Tooltip } from "antd";
import {
  DashboardOutlined,
  SwapOutlined,
  AreaChartOutlined,
  WalletOutlined,
  BellOutlined,
  FolderOutlined,
  TeamOutlined,
  TrophyOutlined,
  UserOutlined,
  LogoutOutlined,
  LeftOutlined,
  RightOutlined,
  CloseOutlined,
  SyncOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import logo from "../../Images/logo.png";
import "./Sidebar.css";

const NAV_SECTIONS = [
  {
    title: "Main",
    items: [
      { path: "/user", label: "Dashboard", icon: DashboardOutlined, exact: true },
      { path: "/user/transactions", label: "Transactions", icon: SwapOutlined },
      { path: "/user/analytics", label: "Analytics", icon: AreaChartOutlined },
    ],
  },
  {
    title: "Manage",
    items: [
      { path: "/user/budgets", label: "Budgets", icon: WalletOutlined },
      { path: "/user/goals", label: "Savings Goals", icon: TrophyOutlined },
      { path: "/user/recurring", label: "Recurring", icon: SyncOutlined },
      { path: "/user/insights", label: "Smart Audit", icon: SafetyCertificateOutlined },
      { path: "/user/bills", label: "Bill Reminders", icon: BellOutlined },
      { path: "/user/categories", label: "Categories", icon: FolderOutlined },
      { path: "/user/groups", label: "Group Expenses", icon: TeamOutlined },
    ],
  },
  {
    title: "Account",
    items: [
      { path: "/user/user-profile", label: "My Profile", icon: UserOutlined },
    ],
  },
];

const getInitials = (name) => {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
};

const Sidebar = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
  onLogoutClick,
}) => {
  const location = useLocation();

  const isActiveRoute = (item) => {
    if (item.exact) {
      return location.pathname === item.path;
    }
    return location.pathname.startsWith(item.path);
  };

  const renderNavLink = (item) => {
    const Icon = item.icon;
    const active = isActiveRoute(item);

    const linkContent = (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.exact}
        onClick={onCloseMobile}
        className={`sidebar-link ${active ? "active" : ""}`}
        aria-label={item.label}
      >
        <span className="sidebar-link-icon">
          <Icon />
        </span>
        {(!collapsed || mobileOpen) && (
          <span className="sidebar-link-label">{item.label}</span>
        )}
      </NavLink>
    );

    if (collapsed && !mobileOpen) {
      return (
        <Tooltip key={item.path} title={item.label} placement="right">
          {linkContent}
        </Tooltip>
      );
    }

    return linkContent;
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`app-sidebar ${collapsed ? "collapsed" : ""} ${
          mobileOpen ? "mobile-open" : ""
        }`}
        aria-label="Primary navigation"
      >
        {/* Brand Header */}
        <div className="sidebar-brand">
          <NavLink to="/user" className="sidebar-brand-link" onClick={onCloseMobile}>
            <img src={logo} alt="Expense Manager Logo" className="sidebar-logo" />
            {(!collapsed || mobileOpen) && (
              <div className="sidebar-brand-text">
                <span className="sidebar-brand-name">ExpensePro</span>
                <span className="sidebar-brand-tagline">Money Tracker</span>
              </div>
            )}
          </NavLink>

          <button
            type="button"
            className="sidebar-close-mobile"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <CloseOutlined />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="sidebar-nav">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="sidebar-section">
              {(!collapsed || mobileOpen) && (
                <div className="sidebar-section-title">{section.title}</div>
              )}
              <div className="sidebar-section-items">
                {section.items.map(renderNavLink)}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom User & Collapse Controls */}
        <div className="sidebar-footer">
          {collapsed && !mobileOpen ? (
            <Tooltip title={`${user?.name || "User"} — My Profile`} placement="right">
              <NavLink
                to="/user/user-profile"
                onClick={onCloseMobile}
                className="sidebar-user sidebar-user-link"
                aria-label="Open My Profile"
              >
                <div className="sidebar-user-avatar">{getInitials(user?.name)}</div>
              </NavLink>
            </Tooltip>
          ) : (
            <NavLink
              to="/user/user-profile"
              onClick={onCloseMobile}
              className="sidebar-user sidebar-user-link"
              aria-label="Open My Profile"
              title="Open My Profile"
            >
              <div className="sidebar-user-avatar">{getInitials(user?.name)}</div>
              <div className="sidebar-user-info">
                <span className="sidebar-user-name" title={user?.name}>
                  {user?.name || "User"}
                </span>
                <span className="sidebar-user-email" title={user?.email}>
                  {user?.email || "Signed in"}
                </span>
              </div>
            </NavLink>
          )}

          <div className="sidebar-footer-actions">
            {collapsed && !mobileOpen ? (
              <Tooltip title="Logout" placement="right">
                <button
                  type="button"
                  className="sidebar-action-btn danger"
                  onClick={onLogoutClick}
                  aria-label="Logout"
                >
                  <LogoutOutlined />
                </button>
              </Tooltip>
            ) : (
              <button
                type="button"
                className="sidebar-action-btn danger"
                onClick={onLogoutClick}
                aria-label="Logout"
              >
                <LogoutOutlined />
                <span>Logout</span>
              </button>
            )}
          </div>
        </div>

        {/* Floating edge collapse toggle on the sidebar border */}
        <Tooltip
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          placement="right"
        >
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <RightOutlined /> : <LeftOutlined />}
          </button>
        </Tooltip>
      </aside>
    </>
  );
};

export default Sidebar;
