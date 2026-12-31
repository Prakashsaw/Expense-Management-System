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
  CloseOutlined,
  SyncOutlined,
  SafetyCertificateOutlined,
  BankOutlined,
  CalculatorOutlined,
  FundOutlined,
  SearchOutlined,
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
      { path: "/user/accounts", label: "Accounts", icon: BankOutlined },
      { path: "/user/investments", label: "Investments", icon: FundOutlined },
      { path: "/user/debt-planner", label: "Debt Planner", icon: CalculatorOutlined },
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
  onOpenCommandPalette,
}) => {
  const location = useLocation();

  const isActiveRoute = (item) => {
    if (item.exact) {
      return location.pathname === item.path;
    }
    return location.pathname.startsWith(item.path);
  };

  const isCompact = collapsed && !mobileOpen;

  const renderNavLink = (item) => {
    const Icon = item.icon;
    const active = isActiveRoute(item);

    return (
      <Tooltip
        key={item.path}
        title={isCompact ? item.label : null}
        placement="right"
        mouseEnterDelay={0.18}
      >
        <NavLink
          to={item.path}
          end={item.exact}
          onClick={onCloseMobile}
          className={`sidebar-link ${active ? "active" : ""}`}
          aria-label={item.label}
        >
          <span className="sidebar-link-icon">
            <Icon />
          </span>
          <span className="sidebar-link-label sb-fade">{item.label}</span>
        </NavLink>
      </Tooltip>
    );
  };

  return (
    <>
      {/* Mobile backdrop — kept mounted so open/close fades smoothly */}
      <div
        className={`sidebar-backdrop ${mobileOpen ? "open" : ""}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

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
            <div className="sidebar-brand-text sb-fade">
              <span className="sidebar-brand-name">ExpensePro</span>
              <span className="sidebar-brand-tagline">Money Tracker</span>
            </div>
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

        {/* Mobile Quick Search / Command Palette trigger */}
        {mobileOpen && onOpenCommandPalette && (
          <div className="sidebar-mobile-search-wrap">
            <button
              type="button"
              className="sidebar-mobile-search-btn"
              onClick={onOpenCommandPalette}
              aria-label="Search and quick jump"
            >
              <SearchOutlined />
              <span>Quick Search / Commands...</span>
            </button>
          </div>
        )}

        {/* Navigation Groups */}
        <nav className="sidebar-nav">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="sidebar-section">
              <div className="sidebar-section-title sb-section-fade">
                {section.title}
              </div>
              <div className="sidebar-section-items">
                {section.items.map(renderNavLink)}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom User & Collapse Controls */}
        <div className="sidebar-footer">
          <Tooltip
            title={isCompact ? `${user?.name || "User"} — My Profile` : null}
            placement="right"
            mouseEnterDelay={0.18}
          >
            <NavLink
              to="/user/user-profile"
              onClick={onCloseMobile}
              className="sidebar-user sidebar-user-link"
              aria-label="Open My Profile"
            >
              <div className="sidebar-user-avatar">{getInitials(user?.name)}</div>
              <div className="sidebar-user-info sb-fade">
                <span className="sidebar-user-name" title={user?.name}>
                  {user?.name || "User"}
                </span>
                <span className="sidebar-user-email" title={user?.email}>
                  {user?.email || "Signed in"}
                </span>
              </div>
            </NavLink>
          </Tooltip>

          <div className="sidebar-footer-actions">
            <Tooltip
              title={isCompact ? "Logout" : null}
              placement="right"
              mouseEnterDelay={0.18}
            >
              <button
                type="button"
                className="sidebar-action-btn danger"
                onClick={onLogoutClick}
                aria-label="Logout"
              >
                <LogoutOutlined className="sidebar-action-icon" />
                <span className="sb-fade">Logout</span>
              </button>
            </Tooltip>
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
            <LeftOutlined
              className={`sidebar-collapse-icon ${collapsed ? "is-collapsed" : ""}`}
            />
          </button>
        </Tooltip>
      </aside>
    </>
  );
};

export default Sidebar;
