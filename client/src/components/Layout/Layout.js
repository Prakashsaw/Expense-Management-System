import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, Button, message } from "antd";
import { ExclamationCircleOutlined, LogoutOutlined } from "@ant-design/icons";
import Footer from "./Footer";
import Header from "./Header";
import Sidebar from "./Sidebar";
import "./Layout.css";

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
  const navigate = useNavigate();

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
        />

        <div className="layout-main">
          <Header
            user={user}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapse}
            onOpenMobile={() => setMobileOpen(true)}
            onLogoutClick={() => setIsLogoutModalVisible(true)}
          />
          <main className="layout-content">{children}</main>
        </div>
      </div>

      <Footer />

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
