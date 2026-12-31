import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Dropdown, Button, Tooltip } from "antd";
import {
  MenuOutlined,
  PlusOutlined,
  UserOutlined,
  LockOutlined,
  DownOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  LogoutOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import ThemeToggle from "../common/ThemeToggle";
import ProfileCircleIcon from "../common/ProfileCircleIcon";
import "./TopBar.css";

const PAGE_META = [
  { match: "/user/transactions", title: "Transactions", subtitle: "Track, filter & export every entry" },
  { match: "/user/analytics", title: "Analytics", subtitle: "Visual insights into income & spending" },
  { match: "/user/budgets", title: "Budgets", subtitle: "Monitor spending limits & alerts" },
  { match: "/user/bills", title: "Bill Reminders", subtitle: "Stay ahead of upcoming due dates" },
  { match: "/user/categories", title: "Categories", subtitle: "Organize income & expense labels" },
  { match: "/user/groups", title: "Group Expenses", subtitle: "Split bills & settle balances" },
  { match: "/user/user-profile", title: "My Profile", subtitle: "Manage your account details & security" },
  { match: "/contact-us", title: "Contact Us", subtitle: "Get help or send us feedback" },
  { match: "/about-us", title: "About Us", subtitle: "Learn about ExpensePro & our mission" },
  { match: "/faq", title: "FAQ", subtitle: "Answers to common questions" },
  { match: "/user/goals", title: "Savings Goals", subtitle: "Track targets and allocate your savings" },
  { match: "/user/recurring", title: "Recurring & Subscriptions", subtitle: "Automate rent, salary, SIPs & repeat entries" },
  { match: "/user/insights", title: "Smart Audit & Forecasts", subtitle: "Duplicates, subscriptions, burn-rate & spending spikes" },
  { match: "/user/accounts", title: "Accounts & Net Worth", subtitle: "Banks, wallets, credit cards & internal transfers" },
  { match: "/user/debt-planner", title: "Debt & EMI Planner", subtitle: "Snowball vs. Avalanche payoff & amortization schedules" },
  { match: "/user/investments", title: "Mutual Funds & SIPs", subtitle: "Live daily AMFI NAV tracker powered by MFapi.in" },
  { match: "/terms-conditions", title: "Terms & Conditions", subtitle: "Service terms and usage guidelines" },
  { match: "/privacy-policy", title: "Privacy Policy", subtitle: "How we protect your personal data" },
  { match: "/user", title: "Dashboard", subtitle: "Your financial overview at a glance" },
];

const Header = ({
  user,
  collapsed,
  onToggleCollapse,
  onOpenMobile,
  onLogoutClick,
  onOpenCommandPalette,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const currentMeta =
    PAGE_META.find((item) =>
      item.match === "/user"
        ? location.pathname === "/user"
        : location.pathname.startsWith(item.match)
    ) || PAGE_META[PAGE_META.length - 1];

  const menuItems = [
    {
      key: "profile",
      icon: <UserOutlined />,
      label: <Link to="/user/user-profile">My Profile</Link>,
    },
    {
      key: "security",
      icon: <LockOutlined />,
      label: <Link to="/user/user-profile?tab=security">Security &amp; Password</Link>,
    },
    ...(onLogoutClick
      ? [
          { type: "divider" },
          {
            key: "logout",
            danger: true,
            icon: <LogoutOutlined />,
            label: "Logout",
            onClick: onLogoutClick,
          },
        ]
      : []),
  ];

  return (
    <header className="app-topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="topbar-icon-btn mobile-only"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
        >
          <MenuOutlined />
        </button>

        <button
          type="button"
          className="topbar-icon-btn desktop-only"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
        </button>

        <div className="topbar-title-group">
          <h1 className="topbar-title">{currentMeta.title}</h1>
          <span className="topbar-subtitle">{currentMeta.subtitle}</span>
        </div>
      </div>

      <div className="topbar-right">
        {onOpenCommandPalette && (
          <Tooltip title="Quick Search & Commands (Ctrl+K)" placement="bottom" trigger="hover">
            <button
              type="button"
              className="topbar-cmdk-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenCommandPalette();
              }}
              aria-label="Open command palette"
            >
              <SearchOutlined />
              <span className="topbar-cmdk-label">Jump</span>
              <span className="topbar-cmdk-kbd">Ctrl K</span>
            </button>
          </Tooltip>
        )}

        <Tooltip title="Add Transaction" placement="bottom" trigger="hover">
          <Button
            type="primary"
            icon={<PlusOutlined />}
            className="topbar-add-btn"
            aria-label="Add Transaction"
            onClick={(e) => {
              e.currentTarget.blur();
              navigate("/user/transactions?new=1");
            }}
          >
            <span className="topbar-add-btn-text">Add Transaction</span>
          </Button>
        </Tooltip>

        <ThemeToggle />

        <Dropdown menu={{ items: menuItems }} placement="bottomRight" trigger={["click"]}>
          <button type="button" className="topbar-user-btn" aria-label="Account menu">
            <ProfileCircleIcon size={18} className="topbar-user-icon" />
            <span className="topbar-user-name">{user?.name || "Account"}</span>
            <DownOutlined className="topbar-user-chevron" />
          </button>
        </Dropdown>
      </div>
    </header>
  );
};

export default Header;
