import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
  Table,
  Modal,
  Card,
  Tag,
  Button,
  message,
  Input,
  Spin,
  Dropdown,
  Select,
  Alert,
  Popconfirm,
  Empty,
  Badge,
} from "antd";
import {
  UserOutlined,
  DollarOutlined,
  EyeOutlined,
  PhoneOutlined,
  MailOutlined,
  CalendarOutlined,
  HomeOutlined,
  TrophyOutlined,
  LogoutOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SearchOutlined,
  ProfileOutlined,
  DownOutlined,
  StopOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  ExportOutlined,
  TeamOutlined,
  SafetyCertificateOutlined,
  InboxOutlined,
  DeleteOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  SwapOutlined,
  CrownOutlined,
  UserDeleteOutlined,
  UndoOutlined,
  ClockCircleOutlined,
  MenuOutlined,
  CloseOutlined,
  SendOutlined,
  MessageOutlined,
  LeftOutlined,
  EditOutlined,
  FileSearchOutlined,
  CloudServerOutlined,
  BarChartOutlined,
  LockOutlined,
  FlagOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { useNavigate, Link } from "react-router-dom";
import moment from "moment";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import { formatUSD, formatCompactUSD, safePercent } from "../../utils/formatters";
import { useTheme } from "../../contexts/ThemeContext";
import OTPInput from "../../components/OTPInput";
import PhoneNumberInput, { parsePhoneValue, validatePhoneValue, formatPhoneDisplay } from "../../components/common/PhoneNumberInput";
import OtpChannelSelector, { usePhoneOtpConfig } from "../../components/common/OtpChannelSelector";
import ThemeToggle from "../../components/common/ThemeToggle";
import ProfileCircleIcon from "../../components/common/ProfileCircleIcon";
import AnnouncementsPanel from "./AnnouncementsPanel";
import SelectedAnnouncementPanel from "./SelectedAnnouncementPanel";
import AdminTwoFactorModal from "./AdminTwoFactorModal";
import AdminSessionModal from "../../components/common/AdminSessionModal";
import {
  AuditLogsPanel,
  SystemHealthPanel,
  PlatformAnalyticsPanel,
  SecuritySessionsPanel,
  FeatureFlagsPanel,
  User360Drawer,
  AdminCommandPalette,
} from "./AdminOpsPanels";
import logo from "../../Images/logo.png";
import "./AdminDashboard.css";
import "./AdminConsoleRedesign.css";

const PROVIDER_COLORS = ["#2563eb", "#059669"];

/** Safely decodes a JWT `exp` claim into epoch milliseconds (returns null if invalid). */
const decodeJwtExpMs = (token) => {
  try {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload?.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
};

const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState("users");
  const [users, setUsers] = useState([]);
  const [adminRequests, setAdminRequests] = useState([]);
  const [contactMessages, setContactMessages] = useState([]);
  const [deletionRequests, setDeletionRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [deletionsLoading, setDeletionsLoading] = useState(false);
  const [actionState, setActionState] = useState(null); // { adminId, type }
  const [currentAdmin, setCurrentAdmin] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("admin")) || null;
    } catch {
      return null;
    }
  });

  const [searchText, setSearchText] = useState("");
  const [providerFilter, setProviderFilter] = useState("ALL");
  const [verifiedFilter, setVerifiedFilter] = useState("ALL");

  const [selectedUser, setSelectedUser] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);

  const [adminProfile, setAdminProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [phoneValue, setPhoneValue] = useState("");
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameValue, setNameValue] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState(null);
  const [phoneOTPModalVisible, setPhoneOTPModalVisible] = useState(false);
  const [phoneOTPSent, setPhoneOTPSent] = useState(false);
  const [phoneOTP, setPhoneOTP] = useState("");
  const [sendingPhoneOTP, setSendingPhoneOTP] = useState(false);
  const [verifyingPhoneOTP, setVerifyingPhoneOTP] = useState(false);
  const [phoneOTPError, setPhoneOTPError] = useState(null);
  const otpConfig = usePhoneOtpConfig();
  const [phoneOTPChannel, setPhoneOTPChannel] = useState("whatsapp");
  const [phoneOTPSentChannel, setPhoneOTPSentChannel] = useState("whatsapp");
  const [phoneOTPFallbackUsed, setPhoneOTPFallbackUsed] = useState(false);
  const [tempPhoneNumber, setTempPhoneNumber] = useState("");
  const [phoneOTPCooldown, setPhoneOTPCooldown] = useState(0);

  // Contact Inbox reply & filter states
  const [messageFilter, setMessageFilter] = useState("ALL"); // "ALL" | "OPEN" | "REPLIED"
  const [replyTarget, setReplyTarget] = useState(null);
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Mobile hamburger drawer & desktop collapsible sidebar state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [user360Id, setUser360Id] = useState(null);
  const [ticketNotesDraft, setTicketNotesDraft] = useState({});
  const [savingTicketId, setSavingTicketId] = useState(null);
  const adminContentRef = useRef(null);

  // Global Ctrl+K / Cmd+K shortcut for Admin Command Palette
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        setCmdkOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Lock background page scroll while mobile admin sidebar drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const activeSectionMeta = useMemo(() => {
    switch (activeTab) {
      case "requests":
        return { title: "Admin Management", subtitle: "Approve requests, manage roles & access" };
      case "messages":
        return { title: "Contact Inbox", subtitle: "Review & reply to user inquiries" };
      case "deletions":
        return { title: "Deletion Requests", subtitle: "Scheduled 7-day account deletions (read-only)" };
      case "announcements":
        return { title: "Announcements", subtitle: "Verified batch email campaigns & unsubscribes" };
      case "platform-analytics":
        return { title: "Platform Analytics", subtitle: "Privacy-safe feature adoption & verification funnel" };
      case "system-health":
        return { title: "System Health", subtitle: "MongoDB ping, cron heartbeats, caches & provider readiness" };
      case "audit-logs":
        return { title: "Audit Logs", subtitle: "Immutable append-only admin action trail" };
      case "security":
        return { title: "Security & Sessions", subtitle: "Active refresh tokens, 2FA adoption & failed login tracking" };
      case "feature-flags":
        return { title: "Feature Flags", subtitle: "Runtime maintenance banner & kill-switches" };
      case "selected-announcement":
        return { title: "Send Selected Email", subtitle: "Targeted test & announcement delivery" };
      case "profile":
        return { title: "Admin Profile", subtitle: "Manage your account, phone verification & 2FA security" };
      default:
        return { title: "Overview & Users", subtitle: "Platform analytics, accounts & oversight" };
    }
  }, [activeTab]);

  const [isDeactivateModalVisible, setIsDeactivateModalVisible] = useState(false);
  const [selfDeactivateReason, setSelfDeactivateReason] = useState("");
  const [submittingSelfDeact, setSubmittingSelfDeact] = useState(false);
  const [cancellingSelfDeact, setCancellingSelfDeact] = useState(false);
  const [isLogoutModalVisible, setIsLogoutModalVisible] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  // Super Admin lifecycle action modal: { mode: "deactivate" | "approveDeact" | "rejectDeact", admin: record }
  const [lifecycleModal, setLifecycleModal] = useState(null);
  const [lifecycleReason, setLifecycleReason] = useState("");

  // Two-Factor Authentication (TOTP + Backup Codes) state
  const [twoFactorStatus, setTwoFactorStatus] = useState({
    totpEnabled: false,
    totpEnabledAt: null,
    backupCodesRemaining: 0,
    backupCodesTotal: 10,
    totpConfigured: true,
    loaded: false,
  });
  const [tfaModalMode, setTfaModalMode] = useState(null); // "setup" | "regenerate" | "disable" | null
  const [tfaBannerDismissed, setTfaBannerDismissed] = useState(false);
  const [resetTfaTarget, setResetTfaTarget] = useState(null);
  const [resetTfaReason, setResetTfaReason] = useState("");
  const [resettingTfa, setResettingTfa] = useState(false);

  // Admin Refresh Token / Session Expired prompt state
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false);
  const sessionExpiredShownRef = useRef(false);

  const [summaryStats, setSummaryStats] = useState({
    totalUsers: 0,
    totalTurnover: 0,
    totalIncome: 0,
    totalExpense: 0,
    transactionCount: 0,
    verifiedUsers: 0,
    unverifiedUsers: 0,
    emailUsers: 0,
    googleUsers: 0,
    pendingAdminRequests: 0,
    pendingDeactivationRequests: 0,
    pendingDeletionRequests: 0,
    contactMessageCount: 0,
  });

  const isSuperAdmin = (currentAdmin?.role || "ADMIN") === "SUPER_ADMIN";
  const hasPendingSelfDeactivation = Boolean(currentAdmin?.deactivationRequest?.isPending);

  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  // OTP cooldown ticker
  useEffect(() => {
    if (phoneOTPCooldown <= 0) return;
    const timer = setInterval(() => {
      setPhoneOTPCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [phoneOTPCooldown]);

  const getAdminSession = useCallback(() => {
    try {
      const raw = localStorage.getItem("admin");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed?.adminId && parsed?.token ? parsed : null;
    } catch {
      return null;
    }
  }, []);

  const performAdminLogout = useCallback(
    async (toastMessage = "Logged out from Admin Dashboard.", redirectTo = "/admin/login") => {
      try {
        const raw = localStorage.getItem("admin");
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed?.refreshToken) {
          await axios
            .post(`${BASE_URL}/api/v1/admin/logout`, {
              refreshToken: parsed.refreshToken,
            })
            .catch(() => {});
        }
      } catch {
        // Best-effort revocation; always clear local session
      }
      sessionExpiredShownRef.current = false;
      setSessionExpiredOpen(false);
      localStorage.removeItem("admin");
      if (toastMessage) message.info(toastMessage);
      navigate(redirectTo);
    },
    [navigate]
  );

  const handleUnauthorized = useCallback(
    (error) => {
      let stored = null;
      try {
        stored = JSON.parse(localStorage.getItem("admin") || "null");
      } catch {
        stored = null;
      }

      const errCode = error?.response?.data?.code;
      const expMs = decodeJwtExpMs(stored?.token);
      const isClientExpired = Boolean(expMs && expMs <= Date.now());

      // If admin has a refresh token and session is expired (not explicitly revoked/invalid),
      // prompt them with the modern "Stay Signed In?" modal instead of kicking them out immediately.
      if (
        stored?.refreshToken &&
        errCode !== "ADMIN_TOKEN_INVALID" &&
        (errCode === "ADMIN_TOKEN_EXPIRED" || isClientExpired || !error)
      ) {
        if (!sessionExpiredShownRef.current) {
          sessionExpiredShownRef.current = true;
          setSessionExpiredOpen(true);
        }
        return;
      }

      sessionExpiredShownRef.current = false;
      setSessionExpiredOpen(false);
      localStorage.removeItem("admin");
      message.error("Admin session expired. Please sign in again.");
      navigate("/admin/login");
    },
    [navigate]
  );

  const fetchDashboardData = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) {
      handleUnauthorized();
      return;
    }
    try {
      setLoading(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/dashboard`,
        { adminId: admin.adminId },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setUsers(data.data.users || []);
        setSummaryStats((prev) => ({ ...prev, ...(data.data.summary || {}) }));
      } else {
        message.error(data.message || "Failed to fetch dashboard data");
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to fetch dashboard data");
    } finally {
      setLoading(false);
    }
  }, [getAdminSession, handleUnauthorized]);

  const syncCurrentAdminProfile = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return;
    try {
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/profile`,
        { adminId: admin.adminId },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success" && data.admin) {
        const merged = {
          ...admin,
          ...data.admin,
          role: data.admin.role || "ADMIN",
          deactivationRequest: data.admin.deactivationRequest || { isPending: false },
        };
        setCurrentAdmin(merged);
        localStorage.setItem("admin", JSON.stringify(merged));
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
    }
  }, [getAdminSession, handleUnauthorized]);

  const fetchAdminRequests = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return;
    try {
      setRequestsLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/requests`, {
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      if (data.status === "success") {
        const list = data.requests || [];
        setAdminRequests(list);
        setSummaryStats((prev) => ({
          ...prev,
          pendingAdminRequests: list.filter((r) => !r.isRequestApproved && r.isActive).length,
          pendingDeactivationRequests: list.filter(
            (r) => r.isRequestApproved && r.isActive && r.deactivationRequest?.isPending
          ).length,
        }));
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to load admin requests.");
    } finally {
      setRequestsLoading(false);
    }
  }, [getAdminSession, handleUnauthorized]);

  const fetchContactMessages = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return;
    try {
      setMessagesLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/contact-messages`, {
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      if (data.status === "success") {
        const list = data.messages || [];
        setContactMessages(list);
        setSummaryStats((prev) => ({ ...prev, contactMessageCount: list.length }));
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to load contact messages.");
    } finally {
      setMessagesLoading(false);
    }
  }, [getAdminSession, handleUnauthorized]);

  const fetchDeletionRequests = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin || (admin.role || "ADMIN") !== "SUPER_ADMIN") return;
    try {
      setDeletionsLoading(true);
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/deletion-requests`, {
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      if (data.status === "success") {
        const list = data.requests || [];
        setDeletionRequests(list);
        setSummaryStats((prev) => ({
          ...prev,
          pendingDeletionRequests: list.filter((r) => r.status === "PENDING").length,
        }));
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else if (error.response?.status !== 403) {
        message.error(getResponseError(error) || "Failed to load deletion requests.");
      }
    } finally {
      setDeletionsLoading(false);
    }
  }, [getAdminSession, handleUnauthorized]);

  useEffect(() => {
    if (
      !isSuperAdmin &&
      (activeTab === "deletions" ||
        activeTab === "announcements" ||
        activeTab === "selected-announcement" ||
        activeTab === "feature-flags")
    ) {
      setActiveTab("users");
    }
  }, [isSuperAdmin, activeTab]);

  useEffect(() => {
    if (isSuperAdmin) {
      fetchDeletionRequests();
    }
  }, [isSuperAdmin, fetchDeletionRequests]);

  const fetchTwoFactorStatus = useCallback(async () => {
    const admin = getAdminSession();
    if (!admin) return;
    try {
      const { data } = await axios.get(`${BASE_URL}/api/v1/admin/2fa/status`, {
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      if (data.status === "success") {
        setTwoFactorStatus({
          totpEnabled: Boolean(data.totpEnabled),
          totpEnabledAt: data.totpEnabledAt || null,
          backupCodesRemaining: data.backupCodesRemaining || 0,
          backupCodesTotal: data.backupCodesTotal || 10,
          totpConfigured: data.totpConfigured !== false,
          loaded: true,
        });
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
    }
  }, [getAdminSession, handleUnauthorized]);

  useEffect(() => {
    const admin = getAdminSession();
    if (!admin) {
      message.error("Please login to access the Admin Dashboard.");
      navigate("/admin/login");
      return;
    }
    syncCurrentAdminProfile();
    fetchTwoFactorStatus();
    fetchDashboardData();
    fetchAdminRequests();
    fetchContactMessages();
  }, [
    getAdminSession,
    navigate,
    syncCurrentAdminProfile,
    fetchTwoFactorStatus,
    fetchDashboardData,
    fetchAdminRequests,
    fetchContactMessages,
  ]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (providerFilter !== "ALL" && (u.registeredWith || "EMAIL") !== providerFilter) {
        return false;
      }
      if (verifiedFilter === "VERIFIED" && !u.isVerified) return false;
      if (verifiedFilter === "UNVERIFIED" && u.isVerified) return false;

      if (!searchText.trim()) return true;
      const q = searchText.toLowerCase().trim();
      return [
        u.userId,
        u.name,
        u.email,
        u.phone,
        u.registeredWith,
        u.gender,
        u.address,
        u.favoriteSport,
        u.isVerified ? "verified" : "not verified",
      ].some((f) => f?.toString().toLowerCase().includes(q));
    });
  }, [users, searchText, providerFilter, verifiedFilter]);

  const providerChartData = useMemo(
    () => [
      { name: "Email Users", value: summaryStats.emailUsers || 0 },
      { name: "Google OAuth", value: summaryStats.googleUsers || 0 },
    ],
    [summaryStats.emailUsers, summaryStats.googleUsers]
  );

  const cashflowChartData = useMemo(
    () => [
      {
        name: "Platform Totals",
        Income: summaryStats.totalIncome || 0,
        Expense: summaryStats.totalExpense || 0,
      },
    ],
    [summaryStats.totalIncome, summaryStats.totalExpense]
  );

  const exportUsersExcel = () => {
    if (!filteredUsers.length) {
      message.warning("No users to export.");
      return;
    }
    const rows = filteredUsers.map((u, i) => ({
      "S.No": i + 1,
      "User ID": u.userId,
      Name: u.name || "",
      Email: u.email,
      Phone: formatPhoneDisplay(u.phone, u.phoneCountryCode),
      Provider: u.registeredWith || "EMAIL",
      Verified: u.isVerified ? "Yes" : "No",
      Transactions: u.transactionCount || 0,
      "Total Income (₹)": u.totalIncome || 0,
      "Total Expense (₹)": u.totalExpense || 0,
      "Total Turnover (₹)": u.totalTurnover || 0,
      "Joined Date": u.createdDate ? moment(u.createdDate).format("YYYY-MM-DD HH:mm") : "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Users");
    const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(new Blob([buf], { type: "application/octet-stream" }), `Admin_Users_${moment().format("DD-MM-YYYY")}.xlsx`);
    message.success("Users exported to Excel!");
  };

  const handleApproveRequest = async (adminId) => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    setActionState({ adminId, type: "approve" });
    try {
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/requests/${adminId}/approve`,
        {},
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        fetchAdminRequests();
      } else {
        message.error(data.message || "Failed to approve request.");
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to approve request.");
    } finally {
      setActionState(null);
    }
  };

  const handleRejectRequest = async () => {
    if (!rejectTarget) return;
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    setActionState({ adminId: rejectTarget.adminId, type: "reject" });
    try {
      const { data } = await axios.delete(
        `${BASE_URL}/api/v1/admin/requests/${rejectTarget.adminId}/reject`,
        {
          headers: { Authorization: `Bearer ${admin.token}` },
          data: { reason: rejectReason.trim() },
        }
      );
      if (data.status === "success") {
        if (data.emailSent === false) {
          message.warning(data.message);
        } else {
          message.success(data.message);
        }
        setRejectTarget(null);
        setRejectReason("");
        fetchAdminRequests();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to reject request.");
    } finally {
      setActionState(null);
    }
  };

  const handleDeleteContactMessage = async (id) => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    try {
      const { data } = await axios.delete(
        `${BASE_URL}/api/v1/admin/contact-messages/${id}`,
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success("Message removed.");
        fetchContactMessages();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to delete message.");
    }
  };

  const openReplyModal = (msg) => {
    setReplyTarget(msg);
    setReplySubject(msg.replySubject || "Re: Your Inquiry — ExpensePro Support");
    setReplyBody("");
  };

  const handleSendContactReply = async () => {
    if (!replyTarget) return;
    if (!replyBody.trim()) {
      message.warning("Please enter a reply message.");
      return;
    }
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    try {
      setSendingReply(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/contact-messages/${replyTarget._id}/reply`,
        {
          subject: replySubject.trim(),
          replyMessage: replyBody.trim(),
        },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        setReplyTarget(null);
        setReplySubject("");
        setReplyBody("");
        fetchContactMessages();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to send reply.");
    } finally {
      setSendingReply(false);
    }
  };

  const filteredContactMessages = useMemo(() => {
    if (messageFilter === "OPEN") {
      return contactMessages.filter((m) => (m.status || "OPEN") === "OPEN");
    }
    if (messageFilter === "IN_PROGRESS") {
      return contactMessages.filter((m) => m.status === "IN_PROGRESS");
    }
    if (messageFilter === "REPLIED") {
      return contactMessages.filter((m) => m.status === "REPLIED");
    }
    if (messageFilter === "RESOLVED") {
      return contactMessages.filter((m) => m.status === "RESOLVED");
    }
    return contactMessages;
  }, [contactMessages, messageFilter]);

  const openMessagesCount = useMemo(
    () => contactMessages.filter((m) => (m.status || "OPEN") === "OPEN").length,
    [contactMessages]
  );
  const inProgressMessagesCount = useMemo(
    () => contactMessages.filter((m) => m.status === "IN_PROGRESS").length,
    [contactMessages]
  );
  const repliedMessagesCount = useMemo(
    () => contactMessages.filter((m) => m.status === "REPLIED").length,
    [contactMessages]
  );
  const resolvedMessagesCount = useMemo(
    () => contactMessages.filter((m) => m.status === "RESOLVED").length,
    [contactMessages]
  );

  const handleUpdateTicketMeta = async (messageId, patch) => {
    try {
      setSavingTicketId(messageId);
      const session = getAdminSession();
      const { data } = await axios.patch(
        `${BASE_URL}/api/v1/admin/contact-messages/${messageId}/meta`,
        patch,
        { headers: { Authorization: `Bearer ${session.token}` } }
      );
      setContactMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, ...data.data } : m))
      );
      message.success(data.message || "Ticket updated.");
    } catch (error) {
      message.error(getResponseError(error, "Failed to update ticket."));
    } finally {
      setSavingTicketId(null);
    }
  };

  const handleRefreshAll = () => {
    syncCurrentAdminProfile();
    fetchTwoFactorStatus();
    fetchDashboardData();
    fetchAdminRequests();
    fetchContactMessages();
    if (isSuperAdmin) fetchDeletionRequests();
  };

  const handleConfirmReset2FA = async () => {
    if (!resetTfaTarget) return;
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    try {
      setResettingTfa(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/admins/${resetTfaTarget.adminId}/reset-2fa`,
        { reason: resetTfaReason.trim() },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        setResetTfaTarget(null);
        setResetTfaReason("");
        fetchAdminRequests();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to reset 2FA.");
    } finally {
      setResettingTfa(false);
    }
  };

  const scrollAdminTop = () => {
    if (adminContentRef.current) {
      adminContentRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 991) setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [mobileMenuOpen]);

  const handleViewProfile = async () => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    setActiveTab("profile");
    setIsEditingPhone(false);
    setIsEditingName(false);
    setNameError(null);
    scrollAdminTop();
    try {
      setProfileLoading(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/profile`,
        { adminId: admin.adminId },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setAdminProfile(data.admin);
        setPhoneValue(data.admin.phone !== "Not Provided" ? data.admin.phone : "");
        fetchTwoFactorStatus();
      } else {
        message.error(data.message || "Failed to load admin profile.");
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to load admin profile.");
    } finally {
      setProfileLoading(false);
    }
  };

  const handleSaveAdminName = async () => {
    const cleaned = (nameValue || "").replace(/\s+/g, " ").trim();
    if (!cleaned || cleaned.length <= 3) {
      setNameError("Name must be greater than 3 characters long.");
      return;
    }
    if (cleaned.length > 60) {
      setNameError("Name cannot exceed 60 characters.");
      return;
    }
    if (!/^[A-Za-z][A-Za-z\s.'-]*$/.test(cleaned)) {
      setNameError("Only letters, spaces, dots, apostrophes, and hyphens are allowed.");
      return;
    }

    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    try {
      setSavingName(true);
      setNameError(null);
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/admin/update-name`,
        { name: cleaned },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success" && data.admin) {
        setAdminProfile((prev) => ({ ...prev, ...data.admin }));
        const merged = { ...admin, ...data.admin };
        setCurrentAdmin(merged);
        localStorage.setItem("admin", JSON.stringify(merged));
        setIsEditingName(false);
        setNameValue(data.admin.name);
        message.success("Name updated successfully!");
        fetchAdminRequests();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else {
        const errMsg = getResponseError(error) || "Failed to update name.";
        setNameError(errMsg);
        message.error(errMsg);
      }
    } finally {
      setSavingName(false);
    }
  };

  const handleUpdatePhone = () => {
    const phoneCheck = validatePhoneValue(phoneValue, adminProfile?.phoneCountryCode || "+91", { required: true });
    if (!phoneCheck.isValid) {
      message.warning(phoneCheck.error || "Please enter a valid mobile number.");
      return;
    }
    setTempPhoneNumber(phoneCheck.fullNumber);
    setPhoneOTPModalVisible(true);
    setPhoneOTPSent(false);
    setPhoneOTP("");
    setPhoneOTPError(null);
  };

  const handleSendAdminPhoneOTP = async () => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    const parsed = parsePhoneValue(tempPhoneNumber, "+91");
    const channelToSend =
      parsed.countryCode && parsed.countryCode !== "+91" ? "whatsapp" : phoneOTPChannel;
    try {
      setSendingPhoneOTP(true);
      setPhoneOTPError(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/send-phone-otp`,
        {
          phoneNumber: parsed.fullNumber || tempPhoneNumber,
          phoneCountryCode: parsed.countryCode,
          channel: channelToSend,
        },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        const activeCh = data.channel || channelToSend;
        setPhoneOTPSent(true);
        setPhoneOTPSentChannel(activeCh);
        setPhoneOTPFallbackUsed(Boolean(data.fallbackUsed));
        setPhoneOTPCooldown(data.cooldownSeconds || 60);
        message.success(
          data.message || `OTP sent successfully via ${activeCh === "whatsapp" ? "WhatsApp" : "SMS"}!`
        );
      }
    } catch (error) {
      if (error.response?.status === 401) return handleUnauthorized();
      const retryAfter = error.response?.data?.retryAfterSeconds;
      if (retryAfter && Number(retryAfter) > 0) setPhoneOTPCooldown(Number(retryAfter));
      const errMsg = getResponseError(error);
      setPhoneOTPError(errMsg);
      message.error(errMsg || "Failed to send OTP.");
    } finally {
      setSendingPhoneOTP(false);
    }
  };

  const handleVerifyAdminPhoneOTP = async () => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    const parsed = parsePhoneValue(tempPhoneNumber, "+91");
    try {
      setVerifyingPhoneOTP(true);
      setPhoneOTPError(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/verify-phone-otp`,
        {
          phoneNumber: parsed.fullNumber || tempPhoneNumber,
          phoneCountryCode: parsed.countryCode,
          otp: phoneOTP,
        },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setAdminProfile((prev) => ({ ...prev, ...data.admin }));
        setIsEditingPhone(false);
        setPhoneOTPModalVisible(false);
        setPhoneOTPSent(false);
        setPhoneOTP("");
        setTempPhoneNumber("");
        message.success("Phone number verified and updated!");
      }
    } catch (error) {
      if (error.response?.status === 401) return handleUnauthorized();
      const errMsg = getResponseError(error);
      setPhoneOTPError(errMsg);
      message.error(errMsg || "Invalid OTP.");
    } finally {
      setVerifyingPhoneOTP(false);
    }
  };

  const handleSubmitSelfDeactivationRequest = async () => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    try {
      setSubmittingSelfDeact(true);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/deactivation-request`,
        { reason: selfDeactivateReason.trim() },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        setIsDeactivateModalVisible(false);
        setSelfDeactivateReason("");
        syncCurrentAdminProfile();
        fetchAdminRequests();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to submit deactivation request.");
    } finally {
      setSubmittingSelfDeact(false);
    }
  };

  const handleCancelSelfDeactivationRequest = async () => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    try {
      setCancellingSelfDeact(true);
      const { data } = await axios.delete(
        `${BASE_URL}/api/v1/admin/deactivation-request`,
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        message.success(data.message);
        syncCurrentAdminProfile();
        fetchAdminRequests();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to cancel deactivation request.");
    } finally {
      setCancellingSelfDeact(false);
    }
  };

  const handleSuperAdminReactivate = async (adminId) => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    setActionState({ adminId, type: "reactivate" });
    try {
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/admin/admins/${adminId}/reactivate`,
        {},
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        if (data.emailSent === false) message.warning(data.message);
        else message.success(data.message);
        fetchAdminRequests();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Failed to reactivate admin.");
    } finally {
      setActionState(null);
    }
  };

  const handleConfirmLifecycleAction = async () => {
    if (!lifecycleModal?.admin) return;
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    const { mode, admin: target } = lifecycleModal;
    setActionState({ adminId: target.adminId, type: mode });
    try {
      let url = "";
      let method = "post";
      if (mode === "deactivate") {
        url = `${BASE_URL}/api/v1/admin/admins/${target.adminId}/deactivate`;
        method = "put";
      } else if (mode === "approveDeact") {
        url = `${BASE_URL}/api/v1/admin/deactivation-requests/${target.adminId}/approve`;
      } else if (mode === "rejectDeact") {
        url = `${BASE_URL}/api/v1/admin/deactivation-requests/${target.adminId}/reject`;
      }
      const { data } = await axios({
        url,
        method,
        data: { reason: lifecycleReason.trim() },
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      if (data.status === "success") {
        if (data.emailSent === false) message.warning(data.message);
        else message.success(data.message);
        setLifecycleModal(null);
        setLifecycleReason("");
        fetchAdminRequests();
      }
    } catch (error) {
      if (error.response?.status === 401) handleUnauthorized();
      else message.error(getResponseError(error) || "Action failed.");
    } finally {
      setActionState(null);
    }
  };

  const confirmLogout = () => {
    setIsLogoutModalVisible(false);
    performAdminLogout("Logged out from Admin Dashboard.", "/");
  };

  // Proactive session expiry watcher — pops the "Session Expired" modal right when the
  // JWT `exp` timestamp is reached (works even when the admin is completely idle, and catches
  // wake-from-sleep / background tab resumes via `visibilitychange`).
  useEffect(() => {
    const token = currentAdmin?.token;
    const refreshToken = currentAdmin?.refreshToken;
    if (!token || !refreshToken) return;

    const expMs = decodeJwtExpMs(token);
    if (!expMs) return;

    const triggerExpiryPrompt = () => {
      if (!sessionExpiredShownRef.current) {
        sessionExpiredShownRef.current = true;
        setSessionExpiredOpen(true);
      }
    };

    const delayMs = expMs - Date.now();
    if (delayMs <= 0) {
      triggerExpiryPrompt();
      return;
    }

    // Cap setTimeout below 32-bit signed max (~24.8 days) just in case
    const safeDelay = Math.min(delayMs, 2147483640);
    const timer = setTimeout(triggerExpiryPrompt, safeDelay);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && Date.now() >= expMs) {
        triggerExpiryPrompt();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentAdmin?.token, currentAdmin?.refreshToken]);

  const handleSessionRefreshed = useCallback(
    (mergedAdmin) => {
      sessionExpiredShownRef.current = false;
      setSessionExpiredOpen(false);
      setCurrentAdmin(mergedAdmin);
      // Silently re-sync active dashboard views so any request that hit 401 recovers cleanly
      fetchDashboardData();
      fetchAdminRequests();
      fetchContactMessages();
      fetchTwoFactorStatus();
      if ((mergedAdmin?.role || "ADMIN") === "SUPER_ADMIN") {
        fetchDeletionRequests();
      }
    },
    [
      fetchDashboardData,
      fetchAdminRequests,
      fetchContactMessages,
      fetchTwoFactorStatus,
      fetchDeletionRequests,
    ]
  );

  const userColumns = [
    {
      title: "User ID",
      dataIndex: "userId",
      key: "userId",
      width: 115,
      render: (t) => <Tag color="blue">{t}</Tag>,
    },
    {
      title: "User",
      key: "user",
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.name || "Unnamed User"}</strong>
          <span>{r.email}</span>
        </div>
      ),
    },
    {
      title: "Provider",
      dataIndex: "registeredWith",
      key: "registeredWith",
      width: 110,
      render: (t) => <Tag color={t === "GOOGLE" ? "orange" : "purple"}>{t || "EMAIL"}</Tag>,
    },
    {
      title: "Verification",
      dataIndex: "isVerified",
      key: "isVerified",
      width: 130,
      render: (v) => (
        <Tag color={v ? "success" : "error"} icon={v ? <CheckCircleOutlined /> : <CloseCircleOutlined />}>
          {v ? "Verified" : "Unverified"}
        </Tag>
      ),
    },
    {
      title: "Tx Count",
      dataIndex: "transactionCount",
      key: "transactionCount",
      width: 100,
      sorter: (a, b) => (a.transactionCount || 0) - (b.transactionCount || 0),
      render: (c) => <strong>{c || 0}</strong>,
    },
    {
      title: "Total Turnover",
      dataIndex: "totalTurnover",
      key: "totalTurnover",
      width: 145,
      sorter: (a, b) => (a.totalTurnover || 0) - (b.totalTurnover || 0),
      render: (val) => (
        <span
          style={{ fontWeight: 700, color: "var(--primary-color)" }}
          title={formatUSD(val)}
        >
          {formatCompactUSD(val)}
        </span>
      ),
    },
    {
      title: "Joined",
      dataIndex: "createdDate",
      key: "createdDate",
      width: 165,
      sorter: (a, b) => moment(a.createdDate).unix() - moment(b.createdDate).unix(),
      render: (t) => (t ? moment(t).format("DD MMM YYYY, HH:mm") : "N/A"),
    },
    {
      title: "Action",
      key: "action",
      width: 155,
      render: (_, record) => (
        <div style={{ display: "inline-flex", gap: 6 }}>
          <Button
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              setUser360Id(record.expenseAppUserId);
            }}
          >
            360°
          </Button>
          <Button
            type="primary"
            size="small"
            icon={<EyeOutlined />}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedUser(record);
              setIsModalVisible(true);
            }}
          >
            View
          </Button>
        </div>
      ),
    },
  ];

  const requestColumns = [
    {
      title: "Applicant / Admin",
      key: "applicant",
      width: 220,
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.name}</strong>
          <span>{r.email}</span>
          {r.deactivationRequest?.isPending && r.deactivationRequest?.reason && (
            <span className="admin-deact-reason">
              Reason: {r.deactivationRequest.reason}
            </span>
          )}
        </div>
      ),
    },
    {
      title: "Role",
      dataIndex: "role",
      key: "role",
      width: 135,
      render: (role) =>
        role === "SUPER_ADMIN" ? (
          <Tag color="gold" icon={<CrownOutlined />}>
            Super Admin
          </Tag>
        ) : (
          <Tag color="geekblue">Admin</Tag>
        ),
    },
    {
      title: "Phone",
      dataIndex: "phone",
      key: "phone",
      width: 165,
      render: (p, r) =>
        p && p !== "Not Provided" ? (
          <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
            {formatPhoneDisplay(p, r.phoneCountryCode)}
          </span>
        ) : (
          <Tag>Not Provided</Tag>
        ),
    },
    {
      title: "Status & 2FA",
      key: "status",
      width: 205,
      render: (_, r) => {
        if (!r.isRequestApproved) {
          return <Tag color="warning">Pending Review</Tag>;
        }
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
            {r.isActive && r.deactivationRequest?.isPending ? (
              <Tag color="orange" icon={<ClockCircleOutlined />}>Deactivation Requested</Tag>
            ) : (
              <Tag color={r.isActive ? "success" : "error"}>
                {r.isActive ? "Approved & Active" : "Deactivated"}
              </Tag>
            )}
            <Tag
              color={r.totpEnabled ? "cyan" : "default"}
              style={{ margin: 0, fontSize: 11 }}
            >
              {r.totpEnabled ? "2FA: Authenticator App" : "2FA: Email OTP"}
            </Tag>
          </div>
        );
      },
    },
    {
      title: "Requested On",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 165,
      render: (t) => (t ? moment(t).format("DD MMM YYYY, HH:mm") : "N/A"),
    },
    {
      title: "Actions",
      key: "actions",
      width: 245,
      render: (_, r) => {
        if (!isSuperAdmin) {
          return <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>View only</span>;
        }
        if (r.role === "SUPER_ADMIN") {
          if (r.adminId !== currentAdmin?.adminId && r.totpEnabled) {
            return (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <Tag color="gold" style={{ margin: 0 }}>Protected</Tag>
                <Button
                  size="small"
                  onClick={() => {
                    setResetTfaTarget(r);
                    setResetTfaReason("");
                  }}
                >
                  Reset 2FA
                </Button>
              </div>
            );
          }
          return <Tag color="gold">Protected</Tag>;
        }
        const isRowBusy = actionState?.adminId === r.adminId;
        const isApproving = isRowBusy && actionState?.type === "approve";
        const isRejecting = isRowBusy && actionState?.type === "reject";
        const isDeactivating = isRowBusy && actionState?.type === "deactivate";
        const isReactivating = isRowBusy && actionState?.type === "reactivate";
        const isApproveDeact = isRowBusy && actionState?.type === "approveDeact";
        const isRejectDeact = isRowBusy && actionState?.type === "rejectDeact";

        if (!r.isRequestApproved) {
          return (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button
                type="primary"
                size="small"
                loading={isApproving}
                disabled={isRowBusy && !isApproving}
                onClick={() => handleApproveRequest(r.adminId)}
              >
                Approve &amp; Email Key
              </Button>
              <Button
                danger
                size="small"
                loading={isRejecting}
                disabled={isRowBusy && !isRejecting}
                onClick={() => {
                  setRejectTarget(r);
                  setRejectReason("");
                }}
              >
                Reject
              </Button>
            </div>
          );
        }

        if (r.isActive && r.deactivationRequest?.isPending) {
          return (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button
                danger
                type="primary"
                size="small"
                loading={isApproveDeact}
                disabled={isRowBusy && !isApproveDeact}
                onClick={() => {
                  setLifecycleModal({ mode: "approveDeact", admin: r });
                  setLifecycleReason("");
                }}
              >
                Approve Deactivation
              </Button>
              <Button
                size="small"
                loading={isRejectDeact}
                disabled={isRowBusy && !isRejectDeact}
                onClick={() => {
                  setLifecycleModal({ mode: "rejectDeact", admin: r });
                  setLifecycleReason("");
                }}
              >
                Decline
              </Button>
            </div>
          );
        }

        if (r.isActive) {
          return (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Button
                danger
                size="small"
                icon={<StopOutlined />}
                loading={isDeactivating}
                disabled={isRowBusy && !isDeactivating}
                onClick={() => {
                  setLifecycleModal({ mode: "deactivate", admin: r });
                  setLifecycleReason("");
                }}
              >
                Deactivate
              </Button>
              {r.totpEnabled && (
                <Button
                  size="small"
                  onClick={() => {
                    setResetTfaTarget(r);
                    setResetTfaReason("");
                  }}
                >
                  Reset 2FA
                </Button>
              )}
            </div>
          );
        }

        return (
          <Popconfirm
            title={`Reactivate ${r.name}?`}
            description="A brand-new 16-character security key will be generated and emailed."
            okText="Reactivate & Email Key"
            onConfirm={() => handleSuperAdminReactivate(r.adminId)}
          >
            <Button
              type="primary"
              size="small"
              icon={<UndoOutlined />}
              loading={isReactivating}
              disabled={isRowBusy && !isReactivating}
            >
              Reactivate
            </Button>
          </Popconfirm>
        );
      },
    },
  ];

  const deletionColumns = [
    {
      title: "User",
      key: "user",
      render: (_, r) => (
        <div className="admin-user-cell">
          <strong>{r.userName || "User"}</strong>
          <span>{r.userEmail}</span>
        </div>
      ),
    },
    {
      title: "Provider",
      dataIndex: "authProvider",
      key: "authProvider",
      width: 105,
      render: (p) => <Tag color={p === "GOOGLE" ? "orange" : "purple"}>{p || "EMAIL"}</Tag>,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 120,
      render: (s) => {
        const color = s === "PENDING" ? "warning" : s === "COMPLETED" ? "error" : "default";
        return <Tag color={color}>{s}</Tag>;
      },
    },
    {
      title: "Requested On",
      dataIndex: "requestedAt",
      key: "requestedAt",
      width: 160,
      render: (t) => (t ? moment(t).format("DD MMM YYYY, HH:mm") : "N/A"),
    },
    {
      title: "Scheduled For",
      key: "scheduledDeletionAt",
      width: 195,
      render: (_, r) => {
        if (!r.scheduledDeletionAt) return "N/A";
        const daysLeft = Math.max(
          0,
          Math.ceil((new Date(r.scheduledDeletionAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
        );
        return (
          <div className="admin-user-cell">
            <strong>{moment(r.scheduledDeletionAt).format("DD MMM YYYY")}</strong>
            {r.status === "PENDING" && (
              <span style={{ color: "#d97706", fontWeight: 600 }}>
                {daysLeft === 0 ? "Due today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
              </span>
            )}
            {r.status === "CANCELLED" && r.cancelledAt && (
              <span>Cancelled {moment(r.cancelledAt).format("DD MMM YYYY")}</span>
            )}
            {r.status === "COMPLETED" && r.completedAt && (
              <span>Deleted {moment(r.completedAt).format("DD MMM YYYY")}</span>
            )}
          </div>
        );
      },
    },
    {
      title: "Reminders",
      dataIndex: "remindersSentCount",
      key: "remindersSentCount",
      width: 100,
      render: (c) => <strong>{c || 0}</strong>,
    },
    {
      title: "Reason",
      dataIndex: "reason",
      key: "reason",
      render: (reason) =>
        reason ? (
          <span style={{ color: "var(--text-primary)" }}>{reason}</span>
        ) : (
          <span style={{ color: "var(--text-secondary)", fontStyle: "italic" }}>Not provided</span>
        ),
    },
  ];

  const totalAdminBadgeCount =
    (summaryStats.pendingAdminRequests || 0) + (summaryStats.pendingDeactivationRequests || 0);

  const verifiedRate = safePercent(summaryStats.verifiedUsers, summaryStats.totalUsers, 0);

  if (loading && users.length === 0) {
    return (
      <div className="admin-dashboard-wrapper">
        <div className="admin-fullscreen-loader">
          <Spin size="large" />
          <p className="admin-fullscreen-loader-text">Loading admin console...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard-wrapper">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="admin-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Desktop Collapsible Admin Sidebar (silky-smooth, zero-jump transitions) */}
      <aside
        className={`admin-sidebar ${sidebarCollapsed ? "collapsed" : ""}`}
        aria-label="Admin navigation"
      >
        <div className="admin-sidebar-brand">
          <button
            type="button"
            className="admin-sidebar-brand-link"
            onClick={() => setActiveTab("users")}
            title="ExpensePro Admin Console"
          >
            <img src={logo} alt="ExpensePro" className="admin-sidebar-logo" />
            <div className="admin-sidebar-brand-text admin-sb-fade">
              <span className="admin-sidebar-brand-name">ExpensePro</span>
              <span className="admin-sidebar-brand-tag">Admin Console</span>
            </div>
          </button>
        </div>

        <nav className="admin-sidebar-nav">
          <div className="admin-sidebar-section">
            <div className="admin-sidebar-section-title admin-sb-section-fade">Oversight</div>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "users" ? "active" : ""}`}
              onClick={() => setActiveTab("users")}
              title={sidebarCollapsed ? "Overview & Users" : undefined}
            >
              <span className="admin-sidebar-link-icon"><TeamOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">Overview &amp; Users</span>
            </button>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "requests" ? "active" : ""}`}
              onClick={() => setActiveTab("requests")}
              title={sidebarCollapsed ? "Admin Management" : undefined}
            >
              <span className="admin-sidebar-link-icon"><SafetyCertificateOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">Admin Management</span>
              {totalAdminBadgeCount > 0 && (
                <Badge count={totalAdminBadgeCount} className="admin-sidebar-badge admin-sb-fade" />
              )}
            </button>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "messages" ? "active" : ""}`}
              onClick={() => setActiveTab("messages")}
              title={sidebarCollapsed ? "Contact Inbox" : undefined}
            >
              <span className="admin-sidebar-link-icon"><InboxOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">Contact Inbox</span>
              {summaryStats.contactMessageCount > 0 && (
                <Badge
                  count={summaryStats.contactMessageCount}
                  className="admin-sidebar-badge admin-sb-fade"
                  style={{ backgroundColor: "#3b82f6" }}
                />
              )}
            </button>
          </div>

          <div className="admin-sidebar-section">
            <div className="admin-sidebar-section-title admin-sb-section-fade">Observability</div>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "platform-analytics" ? "active" : ""}`}
              onClick={() => setActiveTab("platform-analytics")}
              title={sidebarCollapsed ? "Platform Analytics" : undefined}
            >
              <span className="admin-sidebar-link-icon"><BarChartOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">Platform Analytics</span>
            </button>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "system-health" ? "active" : ""}`}
              onClick={() => setActiveTab("system-health")}
              title={sidebarCollapsed ? "System Health" : undefined}
            >
              <span className="admin-sidebar-link-icon"><CloudServerOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">System Health</span>
            </button>
          </div>

          <div className="admin-sidebar-section">
            <div className="admin-sidebar-section-title admin-sb-section-fade">Governance</div>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "audit-logs" ? "active" : ""}`}
              onClick={() => setActiveTab("audit-logs")}
              title={sidebarCollapsed ? "Audit Logs" : undefined}
            >
              <span className="admin-sidebar-link-icon"><FileSearchOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">Audit Logs</span>
            </button>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "security" ? "active" : ""}`}
              onClick={() => setActiveTab("security")}
              title={sidebarCollapsed ? "Security & Sessions" : undefined}
            >
              <span className="admin-sidebar-link-icon"><LockOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">Security &amp; Sessions</span>
            </button>
          </div>

          {isSuperAdmin && (
            <div className="admin-sidebar-section">
              <div className="admin-sidebar-section-title admin-sb-section-fade">Super Admin</div>
              <button
                type="button"
                className={`admin-sidebar-link ${activeTab === "feature-flags" ? "active" : ""}`}
                onClick={() => setActiveTab("feature-flags")}
                title={sidebarCollapsed ? "Feature Flags" : undefined}
              >
                <span className="admin-sidebar-link-icon"><FlagOutlined /></span>
                <span className="admin-sidebar-link-label admin-sb-fade">Feature Flags</span>
              </button>
              <button
                type="button"
                className={`admin-sidebar-link ${activeTab === "deletions" ? "active" : ""}`}
                onClick={() => setActiveTab("deletions")}
                title={sidebarCollapsed ? "Deletion Requests" : undefined}
              >
                <span className="admin-sidebar-link-icon"><UserDeleteOutlined /></span>
                <span className="admin-sidebar-link-label admin-sb-fade">Deletion Requests</span>
                {summaryStats.pendingDeletionRequests > 0 && (
                  <Badge
                    count={summaryStats.pendingDeletionRequests}
                    className="admin-sidebar-badge admin-sb-fade"
                    style={{ backgroundColor: "#f59e0b" }}
                  />
                )}
              </button>
              <button
                type="button"
                className={`admin-sidebar-link ${activeTab === "announcements" ? "active" : ""}`}
                onClick={() => setActiveTab("announcements")}
                title={sidebarCollapsed ? "Announcements" : undefined}
              >
                <span className="admin-sidebar-link-icon"><MailOutlined /></span>
                <span className="admin-sidebar-link-label admin-sb-fade">Announcements</span>
              </button>
              <button
                type="button"
                className={`admin-sidebar-link ${activeTab === "selected-announcement" ? "active" : ""}`}
                onClick={() => setActiveTab("selected-announcement")}
                title={sidebarCollapsed ? "Send Selected Email" : undefined}
              >
                <span className="admin-sidebar-link-icon"><SendOutlined /></span>
                <span className="admin-sidebar-link-label admin-sb-fade">Send Selected Email</span>
              </button>
            </div>
          )}

          <div className="admin-sidebar-section">
            <div className="admin-sidebar-section-title admin-sb-section-fade">Account</div>
            <button
              type="button"
              className={`admin-sidebar-link ${activeTab === "profile" ? "active" : ""}`}
              onClick={handleViewProfile}
              title={sidebarCollapsed ? "Admin Profile" : undefined}
            >
              <span className="admin-sidebar-link-icon"><ProfileOutlined /></span>
              <span className="admin-sidebar-link-label admin-sb-fade">Admin Profile</span>
            </button>
          </div>
        </nav>

        <div className="admin-sidebar-footer">
          <button
            type="button"
            className="admin-sidebar-user admin-sidebar-user-btn"
            onClick={handleViewProfile}
            title={sidebarCollapsed ? `${currentAdmin?.name || "Admin"} — Open Profile` : "Open Admin Profile"}
          >
            <div className={`admin-sidebar-avatar ${isSuperAdmin ? "super" : "standard"}`}>
              {(currentAdmin?.name || "A")
                .trim()
                .split(/\s+/)
                .map((w) => w[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </div>
            <div className="admin-sidebar-user-info admin-sb-fade">
              <span className="admin-sidebar-user-name">
                {currentAdmin?.name || "Admin"}
              </span>
              <span
                className={`admin-role-badge admin-sidebar-role-pill ${
                  isSuperAdmin ? "super" : "standard"
                }`}
              >
                {isSuperAdmin ? (
                  <>
                    <CrownOutlined /> Super Admin
                  </>
                ) : (
                  <>
                    <SafetyCertificateOutlined /> Admin
                  </>
                )}
              </span>
            </div>
          </button>
          <button
            type="button"
            className="admin-sidebar-logout-btn"
            onClick={() => setIsLogoutModalVisible(true)}
            title={sidebarCollapsed ? "Logout" : undefined}
          >
            <LogoutOutlined className="admin-sidebar-logout-icon" />
            <span className="admin-sb-fade admin-sidebar-logout-label">Logout</span>
          </button>
        </div>

        <button
          type="button"
          className="admin-sidebar-collapse-btn"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <LeftOutlined className="admin-collapse-chevron" />
        </button>
      </aside>

      <div className="admin-main-shell">
      {/* Header (exact 72px height aligned with Sidebar brand box) */}
      <header className="admin-dashboard-header">
        <div className="admin-header-content">
          <div className="admin-header-left">
            <div className="admin-header-brand-mobile">
              <img src={logo} alt="ExpensePro" className="admin-header-logo-mobile" />
            </div>
            <div className="admin-header-text">
              <div className="admin-header-title-row">
                <h1 className="admin-header-title">{activeSectionMeta.title}</h1>
              </div>
              <p className="admin-header-subtitle">{activeSectionMeta.subtitle}</p>
            </div>
          </div>

          {/* Desktop Controls */}
          <div className="admin-header-buttons">
            <button
              type="button"
              className="admin-cmdk-btn"
              onClick={() => setCmdkOpen(true)}
              aria-label="Open admin command palette"
            >
              <SearchOutlined />
              <span className="admin-cmdk-label">Jump</span>
              <span className="admin-cmdk-kbd">Ctrl K</span>
            </button>
            <button
              type="button"
              className="admin-hdr-ghost-btn"
              onClick={handleRefreshAll}
            >
              <ReloadOutlined /> Refresh
            </button>
            <div className="admin-theme-wrap">
              <ThemeToggle />
            </div>
            <Dropdown
              overlayClassName="admin-account-dropdown"
              menu={{
                items: [
                  {
                    key: "account-header",
                    disabled: true,
                    className: "admin-dropdown-header-item",
                    label: (
                      <div className="admin-dd-profile-card">
                        <div className={`admin-dd-avatar ${isSuperAdmin ? "super" : "standard"}`}>
                          {(currentAdmin?.name || "A")
                            .trim()
                            .split(/\s+/)
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()}
                        </div>
                        <div className="admin-dd-identity">
                          <div className="admin-dd-name">
                            {currentAdmin?.name || "Admin"}
                          </div>
                          <div className="admin-dd-email">
                            {currentAdmin?.email || ""}
                          </div>
                          <span className={`admin-dd-role-pill ${isSuperAdmin ? "super" : "standard"}`}>
                            {isSuperAdmin ? (
                              <>
                                <CrownOutlined /> Super Admin
                              </>
                            ) : (
                              <>
                                <SafetyCertificateOutlined /> Admin
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    ),
                  },
                  { type: "divider" },
                  {
                    key: "profile",
                    className: "admin-dd-action-item",
                    icon: <ProfileOutlined className="admin-dd-icon" />,
                    label: (
                      <div className="admin-dd-action-text">
                        <strong>Admin Profile</strong>
                        <span>View &amp; edit account details</span>
                      </div>
                    ),
                    onClick: handleViewProfile,
                  },
                  ...(!isSuperAdmin
                    ? [
                        hasPendingSelfDeactivation
                          ? {
                              key: "cancel-deactivate",
                              className: "admin-dd-action-item",
                              icon: <UndoOutlined className="admin-dd-icon" />,
                              label: (
                                <div className="admin-dd-action-text">
                                  <strong>
                                    {cancellingSelfDeact
                                      ? "Cancelling..."
                                      : "Cancel Deactivation"}
                                  </strong>
                                  <span>Withdraw pending request</span>
                                </div>
                              ),
                              disabled: cancellingSelfDeact,
                              onClick: handleCancelSelfDeactivationRequest,
                            }
                          : {
                              key: "request-deactivate",
                              className: "admin-dd-action-item warning",
                              icon: <StopOutlined className="admin-dd-icon" />,
                              label: (
                                <div className="admin-dd-action-text">
                                  <strong>Request Deactivation</strong>
                                  <span>Send request to Super Admin</span>
                                </div>
                              ),
                              onClick: () => {
                                setSelfDeactivateReason("");
                                setIsDeactivateModalVisible(true);
                              },
                            },
                      ]
                    : []),
                  { type: "divider" },
                  {
                    key: "logout",
                    className: "admin-dd-action-item danger",
                    icon: <LogoutOutlined className="admin-dd-icon" />,
                    label: (
                      <div className="admin-dd-action-text">
                        <strong>Logout</strong>
                        <span>Sign out of Admin Console</span>
                      </div>
                    ),
                    onClick: () => setIsLogoutModalVisible(true),
                  },
                ],
              }}
              trigger={["click"]}
              placement="bottomRight"
            >
              <button
                type="button"
                className="admin-hdr-ghost-btn admin-profile-pill-btn"
                disabled={profileLoading}
                aria-label="Admin account menu"
              >
                <ProfileCircleIcon size={18} />
                <span>{currentAdmin?.name ? currentAdmin.name.split(" ")[0] : "Admin"}</span>
                <DownOutlined style={{ fontSize: 10, color: "#94a3b8" }} />
              </button>
            </Dropdown>
          </div>

          {/* Mobile Controls (Theme + Hamburger) */}
          <div className="admin-mobile-controls">
            <div className="admin-theme-wrap">
              <ThemeToggle />
            </div>
            <button
              type="button"
              className="admin-hamburger-btn"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close admin menu" : "Open admin menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <CloseOutlined /> : <MenuOutlined />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Left Slide-Over Admin Sidebar Drawer */}
      <aside
        className={`admin-mobile-drawer ${mobileMenuOpen ? "open" : ""}`}
        aria-hidden={!mobileMenuOpen}
        aria-label="Admin mobile navigation"
      >
        <div className="admin-mobile-drawer-brand">
          <div className="admin-sidebar-brand-left">
            <img src={logo} alt="ExpensePro" className="admin-sidebar-logo" />
            <div className="admin-sidebar-brand-text">
              <span className="admin-sidebar-brand-title">ExpensePro</span>
              <span className="admin-sidebar-brand-sub">Admin Console</span>
            </div>
          </div>
          <button
            type="button"
            className="admin-mobile-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <CloseOutlined />
          </button>
        </div>

        <div className="admin-mobile-drawer-inner">
          <div className="admin-mobile-section-label">Oversight</div>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "users" ? "active" : ""}`}
            onClick={() => { setActiveTab("users"); setMobileMenuOpen(false); }}
          >
            <span><TeamOutlined /> Overview &amp; Users</span>
          </button>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "requests" ? "active" : ""}`}
            onClick={() => { setActiveTab("requests"); setMobileMenuOpen(false); }}
          >
            <span><SafetyCertificateOutlined /> Admin Management</span>
            {totalAdminBadgeCount > 0 && <Badge count={totalAdminBadgeCount} />}
          </button>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "messages" ? "active" : ""}`}
            onClick={() => { setActiveTab("messages"); setMobileMenuOpen(false); }}
          >
            <span><InboxOutlined /> Contact Inbox</span>
            {summaryStats.contactMessageCount > 0 && (
              <Badge count={summaryStats.contactMessageCount} style={{ backgroundColor: "#3b82f6" }} />
            )}
          </button>
          <div className="admin-mobile-section-label" style={{ marginTop: 8 }}>Observability &amp; Governance</div>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "platform-analytics" ? "active" : ""}`}
            onClick={() => { setActiveTab("platform-analytics"); setMobileMenuOpen(false); }}
          >
            <span><BarChartOutlined /> Platform Analytics</span>
          </button>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "system-health" ? "active" : ""}`}
            onClick={() => { setActiveTab("system-health"); setMobileMenuOpen(false); }}
          >
            <span><CloudServerOutlined /> System Health</span>
          </button>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "audit-logs" ? "active" : ""}`}
            onClick={() => { setActiveTab("audit-logs"); setMobileMenuOpen(false); }}
          >
            <span><FileSearchOutlined /> Audit Logs</span>
          </button>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "security" ? "active" : ""}`}
            onClick={() => { setActiveTab("security"); setMobileMenuOpen(false); }}
          >
            <span><LockOutlined /> Security &amp; Sessions</span>
          </button>

          {isSuperAdmin && (
            <>
              <div className="admin-mobile-section-label" style={{ marginTop: 8 }}>Super Admin</div>
              <button
                type="button"
                className={`admin-mobile-nav-item ${activeTab === "feature-flags" ? "active" : ""}`}
                onClick={() => { setActiveTab("feature-flags"); setMobileMenuOpen(false); }}
              >
                <span><FlagOutlined /> Feature Flags</span>
              </button>
              <button
                type="button"
                className={`admin-mobile-nav-item ${activeTab === "deletions" ? "active" : ""}`}
                onClick={() => { setActiveTab("deletions"); setMobileMenuOpen(false); }}
              >
                <span><UserDeleteOutlined /> Deletion Requests</span>
                {summaryStats.pendingDeletionRequests > 0 && (
                  <Badge count={summaryStats.pendingDeletionRequests} style={{ backgroundColor: "#f59e0b" }} />
                )}
              </button>
              <button
                type="button"
                className={`admin-mobile-nav-item ${activeTab === "announcements" ? "active" : ""}`}
                onClick={() => { setActiveTab("announcements"); setMobileMenuOpen(false); }}
              >
                <span><MailOutlined /> Announcements</span>
              </button>
              <button
                type="button"
                className={`admin-mobile-nav-item ${activeTab === "selected-announcement" ? "active" : ""}`}
                onClick={() => { setActiveTab("selected-announcement"); setMobileMenuOpen(false); }}
              >
                <span><SendOutlined /> Send Selected Email</span>
              </button>
            </>
          )}

          <div className="admin-mobile-divider" />
          <div className="admin-mobile-section-label">Account &amp; Actions</div>
          <button
            type="button"
            className={`admin-mobile-nav-item ${activeTab === "profile" ? "active" : ""}`}
            onClick={() => { setMobileMenuOpen(false); handleViewProfile(); }}
          >
            <span><ProfileOutlined /> Admin Profile</span>
          </button>
          <button
            type="button"
            className="admin-mobile-nav-item"
            onClick={() => { setMobileMenuOpen(false); handleRefreshAll(); }}
          >
            <span><ReloadOutlined /> Refresh Data</span>
          </button>
          {!isSuperAdmin && (
            hasPendingSelfDeactivation ? (
              <button
                type="button"
                className="admin-mobile-nav-item"
                onClick={() => { setMobileMenuOpen(false); handleCancelSelfDeactivationRequest(); }}
              >
                <span><UndoOutlined /> Cancel Deactivation Request</span>
              </button>
            ) : (
              <button
                type="button"
                className="admin-mobile-nav-item danger"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSelfDeactivateReason("");
                  setIsDeactivateModalVisible(true);
                }}
              >
                <span><StopOutlined /> Request Account Deactivation</span>
              </button>
            )
          )}
        </div>

        <div className="admin-mobile-drawer-footer">
          <button
            type="button"
            className="admin-sidebar-user admin-sidebar-user-btn"
            onClick={() => { setMobileMenuOpen(false); handleViewProfile(); }}
          >
            <div className={`admin-sidebar-avatar ${isSuperAdmin ? "super" : "standard"}`}>
              {(currentAdmin?.name || "A")
                .trim()
                .split(/\s+/)
                .map((w) => w[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </div>
            <div className="admin-sidebar-user-info">
              <span className="admin-sidebar-user-name">
                {currentAdmin?.name || "Admin"}
              </span>
              <span
                className={`admin-role-badge admin-sidebar-role-pill ${
                  isSuperAdmin ? "super" : "standard"
                }`}
              >
                {isSuperAdmin ? (
                  <>
                    <CrownOutlined /> Super Admin
                  </>
                ) : (
                  <>
                    <SafetyCertificateOutlined /> Admin
                  </>
                )}
              </span>
            </div>
          </button>
          <button
            type="button"
            className="admin-sidebar-logout-btn"
            onClick={() => { setMobileMenuOpen(false); setIsLogoutModalVisible(true); }}
          >
            <LogoutOutlined />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="admin-dashboard-content" ref={adminContentRef}>
        <div className="admin-dashboard-container">
          {/* Dynamic Admin Console Breadcrumb Bar */}
          <nav className="admin-breadcrumb" aria-label="Breadcrumb">
            <button
              type="button"
              className="admin-breadcrumb-link"
              onClick={() => setActiveTab("users")}
            >
              Admin
            </button>
            {["feature-flags", "deletions", "announcements", "selected-announcement"].includes(activeTab) && (
              <>
                <ArrowRightOutlined className="admin-breadcrumb-sep" aria-hidden="true" />
                <span className="admin-breadcrumb-link" style={{ cursor: "default" }}>
                  Super Admin
                </span>
              </>
            )}
            <ArrowRightOutlined className="admin-breadcrumb-sep" aria-hidden="true" />
            <span className="admin-breadcrumb-current" aria-current="page">
              {activeSectionMeta.title}
            </span>
          </nav>
          {isSuperAdmin &&
            twoFactorStatus.loaded &&
            !twoFactorStatus.totpEnabled &&
            !tfaBannerDismissed && (
              <Alert
                type="warning"
                showIcon
                closable
                onClose={() => setTfaBannerDismissed(true)}
                style={{ marginBottom: 16, borderRadius: 12 }}
                message="Strongly Recommended: Enable Authenticator App (TOTP) for Super Admin"
                description="Your account currently uses Email OTP. Enabling Google Authenticator / Authy / 1Password protects your Super Admin console even if your email inbox is compromised, and issues 10 single-use backup recovery codes."
                action={
                  <Button
                    type="primary"
                    size="small"
                    icon={<SafetyCertificateOutlined />}
                    onClick={() => setTfaModalMode("setup")}
                  >
                    Set Up Authenticator App
                  </Button>
                }
              />
            )}

          {!isSuperAdmin && hasPendingSelfDeactivation && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16, borderRadius: 12 }}
              message="Your account deactivation request is pending Super Admin review"
              description={
                currentAdmin?.deactivationRequest?.reason
                  ? `Submitted reason: ${currentAdmin.deactivationRequest.reason}`
                  : "You will be notified by email once a Super Admin approves or declines your request."
              }
              action={
                <Button
                  size="small"
                  loading={cancellingSelfDeact}
                  onClick={handleCancelSelfDeactivationRequest}
                >
                  Cancel Request
                </Button>
              }
            />
          )}

          {/* Tab Switcher */}
          <div className="admin-tabs-bar">
            <button
              type="button"
              className={`admin-tab-btn ${activeTab === "users" ? "active" : ""}`}
              onClick={() => setActiveTab("users")}
            >
              <TeamOutlined /> Overview &amp; Users
            </button>
            <button
              type="button"
              className={`admin-tab-btn ${activeTab === "requests" ? "active" : ""}`}
              onClick={() => setActiveTab("requests")}
            >
              <SafetyCertificateOutlined /> Admin Management
              {totalAdminBadgeCount > 0 && (
                <Badge count={totalAdminBadgeCount} style={{ marginLeft: 4 }} />
              )}
            </button>
            <button
              type="button"
              className={`admin-tab-btn ${activeTab === "messages" ? "active" : ""}`}
              onClick={() => setActiveTab("messages")}
            >
              <InboxOutlined /> Contact Inbox
              {summaryStats.contactMessageCount > 0 && (
                <Badge
                  count={summaryStats.contactMessageCount}
                  style={{ marginLeft: 4, backgroundColor: "#3b82f6" }}
                />
              )}
            </button>
            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  className={`admin-tab-btn ${activeTab === "deletions" ? "active" : ""}`}
                  onClick={() => setActiveTab("deletions")}
                >
                  <UserDeleteOutlined /> Deletion Requests
                  {summaryStats.pendingDeletionRequests > 0 && (
                    <Badge
                      count={summaryStats.pendingDeletionRequests}
                      style={{ marginLeft: 4, backgroundColor: "#f59e0b" }}
                    />
                  )}
                </button>
                <button
                  type="button"
                  className={`admin-tab-btn ${activeTab === "announcements" ? "active" : ""}`}
                  onClick={() => setActiveTab("announcements")}
                >
                  <MailOutlined /> Announcements
                </button>
                <button
                  type="button"
                  className={`admin-tab-btn ${activeTab === "selected-announcement" ? "active" : ""}`}
                  onClick={() => setActiveTab("selected-announcement")}
                >
                  <SendOutlined /> Send Selected Email
                </button>
              </>
            )}
          </div>

          {/* TAB 1: OVERVIEW & USERS */}
          {activeTab === "users" && (
            <>
              <div className="admin-kpi-grid-6">
                <div className="admin-kpi-tile primary">
                  <div className="admin-kpi-top">
                    <span className="admin-kpi-label">Total Users</span>
                    <span className="admin-kpi-icon-chip hero"><UserOutlined /></span>
                  </div>
                  <span className="admin-kpi-val">{summaryStats.totalUsers}</span>
                  <span className="admin-kpi-sub">
                    {summaryStats.emailUsers} Email &bull; {summaryStats.googleUsers} Google
                  </span>
                </div>
                <div className="admin-kpi-tile">
                  <div className="admin-kpi-top">
                    <span className="admin-kpi-label">Verified Rate</span>
                    <span className="admin-kpi-icon-chip emerald"><CheckCircleOutlined /></span>
                  </div>
                  <span className="admin-kpi-val">{verifiedRate}%</span>
                  <span className="admin-kpi-sub">
                    {summaryStats.verifiedUsers} verified &bull; {summaryStats.unverifiedUsers} pending
                  </span>
                </div>
                <div className="admin-kpi-tile">
                  <div className="admin-kpi-top">
                    <span className="admin-kpi-label">Transactions</span>
                    <span className="admin-kpi-icon-chip slate"><SwapOutlined /></span>
                  </div>
                  <span className="admin-kpi-val">{summaryStats.transactionCount}</span>
                  <span className="admin-kpi-sub">Total platform entries</span>
                </div>
                <div className="admin-kpi-tile" title={formatUSD(summaryStats.totalIncome)}>
                  <div className="admin-kpi-top">
                    <span className="admin-kpi-label">Total Income</span>
                    <span className="admin-kpi-icon-chip emerald"><ArrowUpOutlined /></span>
                  </div>
                  <span className="admin-kpi-val positive">
                    {formatCompactUSD(summaryStats.totalIncome)}
                  </span>
                  <span className="admin-kpi-sub">{formatUSD(summaryStats.totalIncome)}</span>
                </div>
                <div className="admin-kpi-tile" title={formatUSD(summaryStats.totalExpense)}>
                  <div className="admin-kpi-top">
                    <span className="admin-kpi-label">Total Expense</span>
                    <span className="admin-kpi-icon-chip rose"><ArrowDownOutlined /></span>
                  </div>
                  <span className="admin-kpi-val negative">
                    {formatCompactUSD(summaryStats.totalExpense)}
                  </span>
                  <span className="admin-kpi-sub">{formatUSD(summaryStats.totalExpense)}</span>
                </div>
                <div className="admin-kpi-tile" title={formatUSD(summaryStats.totalTurnover)}>
                  <div className="admin-kpi-top">
                    <span className="admin-kpi-label">Total Turnover</span>
                    <span className="admin-kpi-icon-chip blue"><DollarOutlined /></span>
                  </div>
                  <span className="admin-kpi-val">
                    {formatCompactUSD(summaryStats.totalTurnover)}
                  </span>
                  <span className="admin-kpi-sub">{formatUSD(summaryStats.totalTurnover)}</span>
                </div>
              </div>

              {/* Charts Row */}
              <div className="admin-charts-row">
                <Card className="admin-panel-card" title="Users by Sign-In Provider">
                  <ResponsiveContainer width="100%" height={220} debounce={280}>
                    <PieChart>
                      <Pie
                        data={providerChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={80}
                        paddingAngle={4}
                      >
                        {providerChartData.map((_, i) => (
                          <Cell key={i} fill={PROVIDER_COLORS[i % PROVIDER_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          background: isDark ? "#1e293b" : "#fff",
                          borderColor: isDark ? "#475569" : "#e2e8f0",
                          borderRadius: 10,
                        }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </Card>

                <Card className="admin-panel-card" title="Platform Cashflow Totals">
                  <ResponsiveContainer width="100%" height={240} debounce={280}>
                    <BarChart
                      data={cashflowChartData}
                      margin={{ top: 12, right: 18, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#e2e8f0"} />
                      <XAxis dataKey="name" tick={{ fill: isDark ? "#cbd5e1" : "#64748b", fontSize: 12 }} />
                      <YAxis
                        width={68}
                        tick={{ fill: isDark ? "#cbd5e1" : "#64748b", fontSize: 12 }}
                        tickFormatter={(v) => formatCompactUSD(v, 1)}
                      />
                      <Tooltip
                        cursor={{
                          fill: isDark
                            ? "rgba(148, 163, 184, 0.08)"
                            : "rgba(37, 99, 235, 0.06)",
                        }}
                        wrapperStyle={{
                          zIndex: 20,
                          maxWidth: "calc(100vw - 72px)",
                          pointerEvents: "none",
                        }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          return (
                            <div className="admin-chart-tooltip">
                              <div className="admin-chart-tooltip-title">{label}</div>
                              {payload.map((entry) => (
                                <div
                                  key={entry.dataKey}
                                  className="admin-chart-tooltip-row"
                                >
                                  <span
                                    className="admin-chart-tooltip-dot"
                                    style={{ background: entry.color }}
                                  />
                                  <span className="admin-chart-tooltip-name">
                                    {entry.name}:
                                  </span>
                                  <span className="admin-chart-tooltip-val">
                                    <strong>{formatCompactUSD(entry.value)}</strong>
                                    <small>{formatUSD(entry.value)}</small>
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        }}
                      />
                      <Legend />
                      <Bar dataKey="Income" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={68} />
                      <Bar dataKey="Expense" fill="#dc2626" radius={[6, 6, 0, 0]} maxBarSize={68} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </div>

              {/* Users Table */}
              <Card className="users-table-card">
                <div className="admin-table-toolbar">
                  <div className="admin-toolbar-left">
                    <h2 className="table-title" style={{ margin: 0 }}>
                      Registered Users ({filteredUsers.length})
                    </h2>
                  </div>
                  <div className="admin-toolbar-right">
                    <Input
                      placeholder="Search name, email, phone, ID..."
                      allowClear
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      prefix={<SearchOutlined />}
                      className="admin-toolbar-search"
                    />
                    <Select
                      value={providerFilter}
                      onChange={setProviderFilter}
                      className="admin-toolbar-select"
                    >
                      <Select.Option value="ALL">All Providers</Select.Option>
                      <Select.Option value="EMAIL">Email</Select.Option>
                      <Select.Option value="GOOGLE">Google</Select.Option>
                    </Select>
                    <Select
                      value={verifiedFilter}
                      onChange={setVerifiedFilter}
                      className="admin-toolbar-select"
                    >
                      <Select.Option value="ALL">All Status</Select.Option>
                      <Select.Option value="VERIFIED">Verified</Select.Option>
                      <Select.Option value="UNVERIFIED">Unverified</Select.Option>
                    </Select>
                    <Button
                      icon={<ExportOutlined />}
                      onClick={exportUsersExcel}
                      className="admin-toolbar-export"
                    >
                      Export
                    </Button>
                  </div>
                </div>
                <Table
                  columns={userColumns}
                  dataSource={filteredUsers}
                  rowKey="userId"
                  scroll={{ x: "max-content" }}
                  pagination={{
                    pageSize: 10,
                    responsive: true,
                    showSizeChanger: true,
                    showTotal: (total) => `${total} users`,
                  }}
                  loading={loading}
                  onRow={(record) => ({
                    onClick: () => {
                      setSelectedUser(record);
                      setIsModalVisible(true);
                    },
                    style: { cursor: "pointer" },
                  })}
                  className="admin-users-table"
                />
              </Card>
            </>
          )}

          {/* TAB 2: ADMIN MANAGEMENT */}
          {activeTab === "requests" && (
            <Card className="users-table-card">
              <div className="admin-table-toolbar">
                <h2 className="table-title" style={{ margin: 0 }}>
                  Admin Management &amp; Access Requests
                </h2>
                <Button icon={<ReloadOutlined />} onClick={fetchAdminRequests} loading={requestsLoading}>
                  Refresh
                </Button>
              </div>
              {!isSuperAdmin && (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16, borderRadius: 10 }}
                  message="Read-Only View"
                  description="Only Super Admins can approve, reject, deactivate, or reactivate administrator accounts. To deactivate your own account, use Admin Menu → Request Account Deactivation."
                />
              )}
              <Table
                columns={requestColumns}
                dataSource={adminRequests}
                rowKey="adminId"
                loading={requestsLoading}
                scroll={{ x: "max-content" }}
                locale={{ emptyText: <Empty description="No admin requests found." /> }}
                className="admin-users-table"
              />
            </Card>
          )}

          {/* TAB 4: ACCOUNT DELETION REQUESTS (SUPER ADMIN ONLY, READ-ONLY) */}
          {isSuperAdmin && activeTab === "deletions" && (
            <Card className="users-table-card">
              <div className="admin-table-toolbar">
                <h2 className="table-title" style={{ margin: 0 }}>
                  User Account Deletion Requests ({deletionRequests.length})
                </h2>
                <Button icon={<ReloadOutlined />} onClick={fetchDeletionRequests} loading={deletionsLoading}>
                  Refresh
                </Button>
              </div>
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16, borderRadius: 10 }}
                message="Read-Only Visibility"
                description="Users receive daily email reminders at 09:00 AM IST during the 7-day grace period and can cancel from My Profile → Security & Password. Permanent deletion runs automatically on Day 7."
              />
              <Table
                columns={deletionColumns}
                dataSource={deletionRequests}
                rowKey="requestId"
                loading={deletionsLoading}
                scroll={{ x: "max-content" }}
                locale={{ emptyText: <Empty description="No user account deletion requests yet." /> }}
                className="admin-users-table"
              />
            </Card>
          )}

          {/* TAB 5: PRODUCT UPDATE ANNOUNCEMENTS (SUPER ADMIN ONLY) */}
          {isSuperAdmin && activeTab === "announcements" && (
            <AnnouncementsPanel
              getAdminSession={getAdminSession}
              onUnauthorized={handleUnauthorized}
            />
          )}

          {/* TAB 6: SEND SELECTED EMAIL ANNOUNCEMENT (SUPER ADMIN ONLY) */}
          {isSuperAdmin && activeTab === "selected-announcement" && (
            <SelectedAnnouncementPanel
              getAdminSession={getAdminSession}
              onUnauthorized={handleUnauthorized}
              currentAdminEmail={currentAdmin?.email || ""}
            />
          )}

          {/* TAB 3: CONTACT US INBOX */}
          {activeTab === "messages" && (
            <Card className="users-table-card">
              <div className="admin-table-toolbar">
                <h2 className="table-title" style={{ margin: 0 }}>
                  Contact Us Messages ({filteredContactMessages.length})
                </h2>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div className="admin-filter-pills">
                    <button
                      type="button"
                      className={`admin-filter-pill ${messageFilter === "ALL" ? "active" : ""}`}
                      onClick={() => setMessageFilter("ALL")}
                    >
                      All ({contactMessages.length})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-pill ${messageFilter === "OPEN" ? "active" : ""}`}
                      onClick={() => setMessageFilter("OPEN")}
                    >
                      Open ({openMessagesCount})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-pill ${messageFilter === "IN_PROGRESS" ? "active" : ""}`}
                      onClick={() => setMessageFilter("IN_PROGRESS")}
                    >
                      In Progress ({inProgressMessagesCount})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-pill ${messageFilter === "REPLIED" ? "active" : ""}`}
                      onClick={() => setMessageFilter("REPLIED")}
                    >
                      Replied ({repliedMessagesCount})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-pill ${messageFilter === "RESOLVED" ? "active" : ""}`}
                      onClick={() => setMessageFilter("RESOLVED")}
                    >
                      Resolved ({resolvedMessagesCount})
                    </button>
                  </div>
                  <Button icon={<ReloadOutlined />} onClick={fetchContactMessages} loading={messagesLoading}>
                    Refresh
                  </Button>
                </div>
              </div>
              {messagesLoading ? (
                <div style={{ textAlign: "center", padding: "48px 0" }}>
                  <Spin />
                </div>
              ) : filteredContactMessages.length === 0 ? (
                <Empty description="No messages match this filter." />
              ) : (
                <div className="admin-messages-list">
                  {filteredContactMessages.map((msg) => {
                    const isReplied = msg.status === "REPLIED";
                    return (
                      <div key={msg._id} className="admin-message-card">
                        <div className="admin-message-head">
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <strong>{msg.name}</strong>
                              <Tag
                                color={
                                  msg.status === "REPLIED"
                                    ? "success"
                                    : msg.status === "RESOLVED"
                                    ? "cyan"
                                    : msg.status === "IN_PROGRESS"
                                    ? "warning"
                                    : "processing"
                                }
                                style={{ margin: 0 }}
                              >
                                {msg.status === "IN_PROGRESS"
                                  ? "In Progress"
                                  : msg.status === "RESOLVED"
                                  ? "Resolved"
                                  : msg.status === "REPLIED"
                                  ? "Replied"
                                  : "Open"}
                              </Tag>
                            </div>
                            <a href={`mailto:${msg.email}`} className="admin-message-email">
                              {msg.email}
                            </a>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span className="admin-message-date">
                              {msg.createdAt ? moment(msg.createdAt).format("DD MMM YYYY, HH:mm") : ""}
                            </span>
                            <Button
                              size="small"
                              type="primary"
                              icon={<MessageOutlined />}
                              onClick={() => openReplyModal(msg)}
                            >
                              {isReplied ? "Reply Again" : "Reply"}
                            </Button>
                            <Popconfirm
                              title="Delete this message?"
                              onConfirm={() => handleDeleteContactMessage(msg._id)}
                              okText="Delete"
                              okButtonProps={{ danger: true }}
                            >
                              <Button size="small" danger icon={<DeleteOutlined />} />
                            </Popconfirm>
                          </div>
                        </div>
                        <p className="admin-message-body">{msg.message}</p>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                          <Select
                            size="small"
                            value={msg.status || "OPEN"}
                            loading={savingTicketId === msg._id}
                            onChange={(nextStatus) => handleUpdateTicketMeta(msg._id, { status: nextStatus })}
                            style={{ minWidth: 135 }}
                          >
                            <Select.Option value="OPEN">Open</Select.Option>
                            <Select.Option value="IN_PROGRESS">In Progress</Select.Option>
                            <Select.Option value="REPLIED">Replied</Select.Option>
                            <Select.Option value="RESOLVED">Resolved</Select.Option>
                          </Select>
                          <Input
                            size="small"
                            placeholder="Internal admin note (never sent to user)..."
                            value={
                              ticketNotesDraft[msg._id] !== undefined
                                ? ticketNotesDraft[msg._id]
                                : msg.internalNotes || ""
                            }
                            onChange={(e) =>
                              setTicketNotesDraft((d) => ({ ...d, [msg._id]: e.target.value }))
                            }
                            style={{ flex: 1, minWidth: 200 }}
                          />
                          <Button
                            size="small"
                            loading={savingTicketId === msg._id}
                            onClick={() =>
                              handleUpdateTicketMeta(msg._id, {
                                internalNotes:
                                  ticketNotesDraft[msg._id] !== undefined
                                    ? ticketNotesDraft[msg._id]
                                    : msg.internalNotes || "",
                              })
                            }
                          >
                            Save Note
                          </Button>
                        </div>
                        {isReplied && msg.replyText && (
                          <div className="admin-message-reply-box">
                            <div className="admin-message-reply-meta">
                              <CheckCircleOutlined style={{ color: "#10b981" }} />
                              <span>
                                Replied by <strong>{msg.repliedBy?.name || "Admin"}</strong>
                                {msg.repliedAt ? ` on ${moment(msg.repliedAt).format("DD MMM YYYY, HH:mm")}` : ""}
                              </span>
                            </div>
                            <p className="admin-message-reply-text">{msg.replyText}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* NEW OPS PANELS: A1, A2, A3, B1, B2 */}
          {activeTab === "platform-analytics" && (
            <PlatformAnalyticsPanel isDark={isDark} />
          )}
          {activeTab === "system-health" && (
            <SystemHealthPanel isSuperAdmin={isSuperAdmin} />
          )}
          {activeTab === "audit-logs" && (
            <AuditLogsPanel isSuperAdmin={isSuperAdmin} />
          )}
          {activeTab === "security" && (
            <SecuritySessionsPanel isSuperAdmin={isSuperAdmin} />
          )}
          {isSuperAdmin && activeTab === "feature-flags" && (
            <FeatureFlagsPanel />
          )}

          {/* TAB: DEDICATED ADMIN PROFILE PAGE */}
          {activeTab === "profile" && (
            <div className="admin-profile-page">
              {profileLoading && !adminProfile ? (
                <Card className="admin-profile-card">
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0" }}>
                    <Spin size="large" />
                    <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>Loading profile...</span>
                  </div>
                </Card>
              ) : adminProfile ? (
                <>
                  {/* Hero Banner */}
                  <div className="admin-profile-page-hero">
                    <div
                      className={`admin-profile-hero-avatar ${
                        adminProfile.role === "SUPER_ADMIN" ? "super" : "standard"
                      }`}
                    >
                      {(adminProfile.name || "A")
                        .trim()
                        .split(/\s+/)
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="admin-profile-hero-info">
                      <div className="admin-profile-hero-name-row">
                        <h3>{adminProfile.name}</h3>
                        <span
                          className={`admin-dd-role-pill ${
                            adminProfile.role === "SUPER_ADMIN" ? "super" : "standard"
                          }`}
                        >
                          {adminProfile.role === "SUPER_ADMIN" ? (
                            <>
                              <CrownOutlined /> Super Admin
                            </>
                          ) : (
                            <>
                              <SafetyCertificateOutlined /> Admin
                            </>
                          )}
                        </span>
                      </div>
                      <p className="admin-profile-hero-email">{adminProfile.email}</p>
                      <div className="admin-profile-hero-meta">
                        <span
                          className={`admin-profile-status-dot ${
                            adminProfile.isActive ? "active" : "inactive"
                          }`}
                        >
                          <span /> {adminProfile.isActive ? "Active Account" : "Inactive"}
                        </span>
                        {adminProfile.createdAt && (
                          <span className="admin-profile-since">
                            Joined {moment(adminProfile.createdAt).format("MMM YYYY")}
                          </span>
                        )}
                        {adminProfile.lastLogin && (
                          <span className="admin-profile-since">
                            Last login {moment(adminProfile.lastLogin).format("DD MMM YYYY, HH:mm")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="admin-profile-hero-actions">
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={handleViewProfile}
                        loading={profileLoading}
                        className="admin-profile-refresh-btn"
                      >
                        Refresh Profile
                      </Button>
                    </div>
                  </div>

                  {/* Two-Column Details & Security Grid */}
                  <div className="admin-profile-page-grid">
                    {/* Account Details Card */}
                    <section className="admin-profile-card">
                      <div className="admin-profile-card-header">
                        <div className="admin-profile-card-icon blue">
                          <ProfileOutlined />
                        </div>
                        <div>
                          <h4>Account Details</h4>
                          <p>Manage your display name and verified phone number.</p>
                        </div>
                      </div>

                      <div className="admin-profile-fields-grid">
                        <div className="admin-profile-field full">
                          <span className="admin-profile-field-label">
                            <UserOutlined /> Full Name
                          </span>
                          {isEditingName ? (
                            <div style={{ marginTop: 8 }}>
                              <Input
                                value={nameValue}
                                onChange={(e) => {
                                  setNameValue(e.target.value);
                                  if (nameError) setNameError(null);
                                }}
                                onPressEnter={handleSaveAdminName}
                                placeholder="Enter full name"
                                maxLength={60}
                                size="large"
                                disabled={savingName}
                                autoFocus
                              />
                              {nameError && (
                                <span className="admin-profile-field-error">
                                  {nameError}
                                </span>
                              )}
                              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                                <Button
                                  type="primary"
                                  loading={savingName}
                                  onClick={handleSaveAdminName}
                                >
                                  Save Changes
                                </Button>
                                <Button
                                  disabled={savingName}
                                  onClick={() => {
                                    setIsEditingName(false);
                                    setNameError(null);
                                    setNameValue(adminProfile.name || "");
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="admin-profile-field-row">
                              <strong className="admin-profile-field-value">
                                {adminProfile.name}
                              </strong>
                              <Button
                                size="small"
                                icon={<EditOutlined />}
                                className="admin-profile-edit-btn"
                                onClick={() => {
                                  setNameValue(adminProfile.name || "");
                                  setNameError(null);
                                  setIsEditingName(true);
                                }}
                              >
                                Edit
                              </Button>
                            </div>
                          )}
                        </div>

                        <div className="admin-profile-field full">
                          <span className="admin-profile-field-label">
                            <MailOutlined /> Email Address
                          </span>
                          <div className="admin-profile-field-row">
                            <strong className="admin-profile-field-value admin-profile-email-value">
                              {adminProfile.email}
                            </strong>
                            <Tag color="success" style={{ margin: 0, flexShrink: 0 }}>
                              Primary
                            </Tag>
                          </div>
                        </div>

                        <div className="admin-profile-field">
                          <span className="admin-profile-field-label">
                            <CrownOutlined /> Role
                          </span>
                          <div className="admin-profile-field-row">
                            <Tag
                              color={adminProfile.role === "SUPER_ADMIN" ? "gold" : "geekblue"}
                              icon={
                                adminProfile.role === "SUPER_ADMIN" ? (
                                  <CrownOutlined />
                                ) : (
                                  <SafetyCertificateOutlined />
                                )
                              }
                              style={{ margin: 0 }}
                            >
                              {adminProfile.role === "SUPER_ADMIN" ? "Super Admin" : "Admin"}
                            </Tag>
                          </div>
                        </div>

                        <div className="admin-profile-field">
                          <span className="admin-profile-field-label">
                            <CheckCircleOutlined /> Account Status
                          </span>
                          <div className="admin-profile-field-row">
                            <Tag
                              color={adminProfile.isActive ? "success" : "error"}
                              style={{ margin: 0 }}
                            >
                              {adminProfile.isActive ? "Active" : "Inactive"}
                            </Tag>
                          </div>
                        </div>

                        <div className="admin-profile-field full">
                          <span className="admin-profile-field-label">
                            <PhoneOutlined /> Phone Number
                          </span>
                          {isEditingPhone ? (
                            <div style={{ marginTop: 8 }}>
                              <PhoneNumberInput
                                value={phoneValue}
                                onChange={(val) => setPhoneValue(val)}
                                defaultCountryCode={adminProfile?.phoneCountryCode || "+91"}
                                size="large"
                              />
                              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                                <Button
                                  type="primary"
                                  disabled={
                                    !validatePhoneValue(
                                      phoneValue,
                                      adminProfile?.phoneCountryCode || "+91",
                                      { required: true }
                                    ).isValid
                                  }
                                  onClick={handleUpdatePhone}
                                >
                                  Verify with OTP
                                </Button>
                                <Button onClick={() => setIsEditingPhone(false)}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="admin-profile-field-row">
                              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <strong>
                                  {formatPhoneDisplay(
                                    adminProfile?.phone,
                                    adminProfile?.phoneCountryCode
                                  )}
                                </strong>
                                {adminProfile.phone && adminProfile.phone !== "Not Provided" && (
                                  <Tag
                                    color={adminProfile.isPhoneVerified ? "success" : "warning"}
                                    style={{ margin: 0 }}
                                  >
                                    {adminProfile.isPhoneVerified ? "Verified" : "Unverified"}
                                  </Tag>
                                )}
                              </div>
                              <Button
                                size="small"
                                icon={<EditOutlined />}
                                className="admin-profile-edit-btn"
                                onClick={() => {
                                  setIsEditingPhone(true);
                                  setPhoneValue(
                                    adminProfile.phone !== "Not Provided" ? adminProfile.phone : ""
                                  );
                                }}
                              >
                                {adminProfile.phone !== "Not Provided" ? "Edit" : "Add"}
                              </Button>
                            </div>
                          )}
                        </div>

                        <div className="admin-profile-field">
                          <span className="admin-profile-field-label">
                            <CalendarOutlined /> Created On
                          </span>
                          <strong>{moment(adminProfile.createdAt).format("DD MMM YYYY")}</strong>
                        </div>

                        <div className="admin-profile-field">
                          <span className="admin-profile-field-label">
                            <ClockCircleOutlined /> Last Login
                          </span>
                          <strong>
                            {adminProfile.lastLogin
                              ? moment(adminProfile.lastLogin).format("DD MMM YYYY, HH:mm")
                              : "Current Session"}
                          </strong>
                        </div>
                      </div>
                    </section>

                    {/* Security & Lifecycle Column */}
                    <div className="admin-profile-side-col">
                      <section className="admin-profile-card">
                        <div className="admin-profile-card-header">
                          <div className="admin-profile-card-icon emerald">
                            <SafetyCertificateOutlined />
                          </div>
                          <div>
                            <h4>Two-Factor Authentication</h4>
                            <p>Protect admin access with authenticator app codes &amp; backups.</p>
                          </div>
                        </div>

                        <div className="admin-profile-security-box">
                          <div className="admin-profile-badge-row">
                            <Tag
                              color={twoFactorStatus.totpEnabled ? "success" : "warning"}
                              style={{ margin: 0 }}
                            >
                              {twoFactorStatus.totpEnabled
                                ? "Authenticator App (TOTP) Active"
                                : "Email OTP Only (Upgrade Recommended)"}
                            </Tag>
                            {twoFactorStatus.totpEnabled && (
                              <Tag
                                color={twoFactorStatus.backupCodesRemaining <= 2 ? "error" : "blue"}
                                style={{ margin: 0 }}
                              >
                                {twoFactorStatus.backupCodesRemaining}/{twoFactorStatus.backupCodesTotal} Backup Codes Left
                              </Tag>
                            )}
                          </div>
                          <p className="admin-profile-security-desc">
                            {twoFactorStatus.totpEnabled
                              ? "Offline TOTP codes protect this account even if your email inbox is compromised."
                              : "Enable Google Authenticator, Microsoft Authenticator, or Authy along with 10 single-use backup codes."}
                          </p>
                          <div className="admin-profile-security-actions">
                            {!twoFactorStatus.totpEnabled ? (
                              <Button
                                type="primary"
                                icon={<SafetyCertificateOutlined />}
                                onClick={() => setTfaModalMode("setup")}
                              >
                                Enable Authenticator App
                              </Button>
                            ) : (
                              <>
                                <Button onClick={() => setTfaModalMode("regenerate")}>
                                  Regenerate Backup Codes
                                </Button>
                                <Button danger onClick={() => setTfaModalMode("disable")}>
                                  Disable TOTP
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </section>

                      <section className="admin-profile-card">
                        <div className="admin-profile-card-header">
                          <div className="admin-profile-card-icon amber">
                            <StopOutlined />
                          </div>
                          <div>
                            <h4>Account Access &amp; Lifecycle</h4>
                            <p>
                              {isSuperAdmin
                                ? "Super Admin accounts have protected platform oversight access."
                                : "Request deactivation if you need to step back from admin duties."}
                            </p>
                          </div>
                        </div>

                        {isSuperAdmin ? (
                          <div className="admin-profile-lifecycle-box protected">
                            <CrownOutlined style={{ color: "#d97706", fontSize: 18 }} />
                            <div>
                              <strong>Protected Super Admin Role</strong>
                              <p>
                                Your account can approve admins, manage platform oversight, and assist with mutual 2FA resets.
                              </p>
                            </div>
                          </div>
                        ) : hasPendingSelfDeactivation ? (
                          <div className="admin-profile-lifecycle-box pending">
                            <div>
                              <strong>Deactivation Request Pending</strong>
                              <p>A Super Admin is reviewing your deactivation request.</p>
                            </div>
                            <Button
                              icon={<UndoOutlined />}
                              loading={cancellingSelfDeact}
                              onClick={handleCancelSelfDeactivationRequest}
                            >
                              Cancel Request
                            </Button>
                          </div>
                        ) : (
                          <div className="admin-profile-lifecycle-box">
                            <div>
                              <strong>Request Account Deactivation</strong>
                              <p>Requires Super Admin approval before access is revoked.</p>
                            </div>
                            <Button
                              danger
                              icon={<StopOutlined />}
                              onClick={() => {
                                setSelfDeactivateReason("");
                                setIsDeactivateModalVisible(true);
                              }}
                            >
                              Request Deactivation
                            </Button>
                          </div>
                        )}
                      </section>
                    </div>
                  </div>
                </>
              ) : (
                <Card className="admin-profile-card">
                  <Empty description="Could not load admin profile." />
                </Card>
              )}
            </div>
          )}
        </div>

        {/* Modern Compact Admin Utility Footer */}
        <footer className="admin-slim-footer" aria-label="Admin console footer">
          <div className="admin-slim-footer-left">
            <span>&copy; {new Date().getFullYear()} ExpensePro Admin</span>
            <span className="admin-footer-sep">&bull;</span>
            <span className="admin-status-indicator">
              <span className="admin-status-dot" /> System Operational
            </span>
          </div>
          <div className="admin-slim-footer-right">
            <Link to="/">User App</Link>
            <Link to="/terms-conditions">Terms</Link>
            <Link to="/privacy-policy">Privacy</Link>
            <Link to="/contact-us">Contact</Link>
            <span className="admin-version-pill">v2.0</span>
            <button
              type="button"
              className="admin-footer-top-btn"
              onClick={scrollAdminTop}
              aria-label="Scroll to top"
            >
              <ArrowUpOutlined />
            </button>
          </div>
        </footer>
      </div>
      </div>

      {/* User Details Modal */}
      <Modal
        title={<span><UserOutlined style={{ marginRight: 8 }} />User Details</span>}
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        footer={[<Button key="close" onClick={() => setIsModalVisible(false)}>Close</Button>]}
        width={760}
        className="user-details-modal"
      >
        {selectedUser && (
          <div className="admin-modal-grid">
            <div className="admin-modal-tile"><span>User ID</span><Tag color="blue">{selectedUser.userId}</Tag></div>
            <div className="admin-modal-tile"><span>Name</span><strong>{selectedUser.name || "Not Provided"}</strong></div>
            <div className="admin-modal-tile"><span><MailOutlined /> Email</span><strong>{selectedUser.email}</strong></div>
            <div className="admin-modal-tile"><span><PhoneOutlined /> Phone</span><strong>{formatPhoneDisplay(selectedUser.phone, selectedUser.phoneCountryCode)}</strong></div>
            <div className="admin-modal-tile"><span>Verification</span><Tag color={selectedUser.isVerified ? "success" : "error"}>{selectedUser.isVerified ? "Verified" : "Unverified"}</Tag></div>
            <div className="admin-modal-tile"><span>Provider</span><Tag color={selectedUser.registeredWith === "GOOGLE" ? "orange" : "purple"}>{selectedUser.registeredWith || "EMAIL"}</Tag></div>
            <div className="admin-modal-tile"><span><CalendarOutlined /> Joined</span><strong>{moment(selectedUser.createdDate).format("DD MMM YYYY")}</strong></div>
            <div className="admin-modal-tile"><span><TrophyOutlined /> Favorite Sport</span><strong>{selectedUser.favoriteSport || "Not Provided"}</strong></div>
            <div className="admin-modal-tile full"><span><HomeOutlined /> Address</span><strong>{selectedUser.address || "Not Provided"}</strong></div>
            <div className="admin-modal-tile" title={formatUSD(selectedUser.totalIncome)}><span>Total Income</span><strong style={{ color: "#059669" }}>{formatCompactUSD(selectedUser.totalIncome)}</strong></div>
            <div className="admin-modal-tile" title={formatUSD(selectedUser.totalExpense)}><span>Total Expense</span><strong style={{ color: "#dc2626" }}>{formatCompactUSD(selectedUser.totalExpense)}</strong></div>
            <div className="admin-modal-tile full" title={formatUSD(selectedUser.totalTurnover)}><span>Total Turnover ({selectedUser.transactionCount || 0} entries)</span><strong style={{ color: "var(--primary-color)" }}>{formatCompactUSD(selectedUser.totalTurnover)} ({formatUSD(selectedUser.totalTurnover)})</strong></div>
          </div>
        )}
      </Modal>

      {/* Phone OTP Modal (with 60s cooldown) */}
      <Modal
        title={<span><PhoneOutlined style={{ marginRight: 8 }} />Verify Admin Phone</span>}
        open={phoneOTPModalVisible}
        onCancel={() => { setPhoneOTPModalVisible(false); setPhoneOTPSent(false); setPhoneOTP(""); setPhoneOTPError(null); }}
        footer={null}
        width={480}
      >
        <div style={{ padding: "12px 0" }}>
          {!phoneOTPSent ? (
            <>
              <p>We will send a 6-digit OTP to <strong>{formatPhoneDisplay(tempPhoneNumber, adminProfile?.phoneCountryCode)}</strong>.</p>
              <OtpChannelSelector
                value={phoneOTPChannel}
                onChange={setPhoneOTPChannel}
                config={otpConfig}
                isIndian={(parsePhoneValue(tempPhoneNumber, "+91").countryCode || "+91") === "+91"}
              />
              {phoneOTPError && <Alert message={phoneOTPError} type="error" showIcon style={{ marginBottom: 14 }} />}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <Button onClick={() => setPhoneOTPModalVisible(false)}>Cancel</Button>
                <Button
                  type="primary"
                  onClick={handleSendAdminPhoneOTP}
                  loading={sendingPhoneOTP}
                  disabled={phoneOTPCooldown > 0}
                >
                  {phoneOTPCooldown > 0 ? `Send OTP (${phoneOTPCooldown}s)` : "Send OTP"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p>
                Enter the 6-digit OTP sent via{" "}
                <strong>{phoneOTPSentChannel === "whatsapp" ? "WhatsApp" : "SMS"}</strong> to{" "}
                <strong>{formatPhoneDisplay(tempPhoneNumber, adminProfile?.phoneCountryCode)}</strong>:
              </p>
              {phoneOTPFallbackUsed && (
                <Alert
                  message="WhatsApp was unavailable, so we sent your OTP via SMS."
                  type="info"
                  showIcon
                  style={{ marginBottom: 14 }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
                <OTPInput otp={phoneOTP.split("")} onChange={(v) => setPhoneOTP(v)} />
              </div>
              {phoneOTPError && <Alert message={phoneOTPError} type="error" showIcon style={{ marginBottom: 14 }} />}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Button
                  type="link"
                  onClick={handleSendAdminPhoneOTP}
                  loading={sendingPhoneOTP}
                  disabled={sendingPhoneOTP || phoneOTPCooldown > 0}
                >
                  {phoneOTPCooldown > 0 ? `Resend OTP in ${phoneOTPCooldown}s` : "Resend OTP"}
                </Button>
                <div style={{ display: "flex", gap: 8 }}>
                  <Button onClick={() => setPhoneOTPModalVisible(false)}>Cancel</Button>
                  <Button type="primary" onClick={handleVerifyAdminPhoneOTP} loading={verifyingPhoneOTP} disabled={phoneOTP.length !== 6}>
                    Verify
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Logout Modal */}
      <Modal
        title={<span style={{ color: "#ef4444" }}><ExclamationCircleOutlined style={{ marginRight: 8 }} />Confirm Logout</span>}
        open={isLogoutModalVisible}
        onCancel={() => setIsLogoutModalVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setIsLogoutModalVisible(false)}>Cancel</Button>,
          <Button key="logout" type="primary" danger icon={<LogoutOutlined />} onClick={confirmLogout}>Logout</Button>,
        ]}
        width={440}
      >
        <p style={{ margin: "8px 0 0", color: "var(--text-primary)" }}>
          Are you sure you want to logout from the Admin Console?
        </p>
      </Modal>

      {/* Reject Admin Request Modal (sends rejection email with optional reason) */}
      <Modal
        title={
          <span style={{ color: "#ef4444" }}>
            <CloseCircleOutlined style={{ marginRight: 8 }} />
            Reject Admin Request
          </span>
        }
        open={Boolean(rejectTarget)}
        onCancel={() => {
          if (actionState?.type === "reject") return;
          setRejectTarget(null);
          setRejectReason("");
        }}
        footer={[
          <Button
            key="cancel"
            disabled={actionState?.type === "reject"}
            onClick={() => {
              setRejectTarget(null);
              setRejectReason("");
            }}
          >
            Cancel
          </Button>,
          <Button
            key="reject"
            type="primary"
            danger
            loading={Boolean(
              rejectTarget &&
                actionState?.adminId === rejectTarget.adminId &&
                actionState?.type === "reject"
            )}
            onClick={handleRejectRequest}
          >
            Reject &amp; Send Email
          </Button>,
        ]}
        width={500}
      >
        {rejectTarget && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <p style={{ margin: 0, color: "var(--text-primary)" }}>
              You are rejecting the admin access request from{" "}
              <strong>{rejectTarget.name}</strong> ({rejectTarget.email}). A
              notification email will be sent to let them know.
            </p>
            <div>
              <label
                htmlFor="reject-reason"
                style={{
                  display: "block",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  marginBottom: 6,
                  color: "var(--text-secondary)",
                }}
              >
                Reason / Note for Requester (Optional)
              </label>
              <Input.TextArea
                id="reject-reason"
                rows={3}
                maxLength={500}
                showCount
                placeholder="e.g., Admin access is currently restricted to internal team members."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Request Self-Deactivation Modal (for Regular Admin -> Routed to Super Admin) */}
      <Modal
        title={<span style={{ color: "#f59e0b" }}><ExclamationCircleOutlined style={{ marginRight: 8 }} />Request Account Deactivation</span>}
        open={isDeactivateModalVisible}
        onCancel={() => !submittingSelfDeact && setIsDeactivateModalVisible(false)}
        footer={[
          <Button key="cancel" onClick={() => setIsDeactivateModalVisible(false)} disabled={submittingSelfDeact}>Cancel</Button>,
          <Button key="confirm" type="primary" danger onClick={handleSubmitSelfDeactivationRequest} loading={submittingSelfDeact}>
            Submit Request to Super Admin
          </Button>,
        ]}
        width={500}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="tx-delete-warning">
            <p className="tx-delete-warning-title">
              <ExclamationCircleOutlined /> Super Admin Approval Required
            </p>
            <p className="tx-delete-warning-text">
              Your account will remain active until a Super Admin approves this request. Both you and the Super Admin will receive email notifications.
            </p>
          </div>
          <div>
            <label
              htmlFor="self-deact-reason"
              style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: 6, color: "var(--text-secondary)" }}
            >
              Reason for Deactivation (Optional)
            </label>
            <Input.TextArea
              id="self-deact-reason"
              rows={3}
              maxLength={400}
              showCount
              placeholder="e.g., Stepping down from platform administration."
              value={selfDeactivateReason}
              onChange={(e) => setSelfDeactivateReason(e.target.value)}
            />
          </div>
        </div>
      </Modal>

      {/* Super Admin Lifecycle Action Modal (Deactivate / Approve Deactivation / Decline Deactivation) */}
      <Modal
        title={
          <span style={{ color: lifecycleModal?.mode === "rejectDeact" ? "var(--text-primary)" : "#ef4444" }}>
            <ExclamationCircleOutlined style={{ marginRight: 8 }} />
            {lifecycleModal?.mode === "deactivate"
              ? "Deactivate Admin Account"
              : lifecycleModal?.mode === "approveDeact"
              ? "Approve Deactivation Request"
              : "Decline Deactivation Request"}
          </span>
        }
        open={Boolean(lifecycleModal)}
        onCancel={() => {
          if (actionState?.type === lifecycleModal?.mode) return;
          setLifecycleModal(null);
          setLifecycleReason("");
        }}
        footer={[
          <Button
            key="cancel"
            disabled={actionState?.type === lifecycleModal?.mode}
            onClick={() => {
              setLifecycleModal(null);
              setLifecycleReason("");
            }}
          >
            Cancel
          </Button>,
          <Button
            key="confirm"
            type="primary"
            danger={lifecycleModal?.mode !== "rejectDeact"}
            loading={Boolean(
              lifecycleModal?.admin &&
                actionState?.adminId === lifecycleModal.admin.adminId &&
                actionState?.type === lifecycleModal.mode
            )}
            onClick={handleConfirmLifecycleAction}
          >
            {lifecycleModal?.mode === "deactivate"
              ? "Deactivate & Email"
              : lifecycleModal?.mode === "approveDeact"
              ? "Approve & Deactivate"
              : "Decline & Email"}
          </Button>,
        ]}
        width={500}
      >
        {lifecycleModal?.admin && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <p style={{ margin: 0, color: "var(--text-primary)" }}>
              {lifecycleModal.mode === "deactivate" && (
                <>
                  Deactivate <strong>{lifecycleModal.admin.name}</strong> ({lifecycleModal.admin.email})? They will lose access immediately and receive an email notification.
                </>
              )}
              {lifecycleModal.mode === "approveDeact" && (
                <>
                  Approve the deactivation request from <strong>{lifecycleModal.admin.name}</strong> ({lifecycleModal.admin.email})? Their account will be deactivated immediately.
                </>
              )}
              {lifecycleModal.mode === "rejectDeact" && (
                <>
                  Decline the deactivation request from <strong>{lifecycleModal.admin.name}</strong> ({lifecycleModal.admin.email})? Their admin account will remain active.
                </>
              )}
            </p>
            <div>
              <label
                htmlFor="lifecycle-reason"
                style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: 6, color: "var(--text-secondary)" }}
              >
                Reason / Note for Admin (Optional)
              </label>
              <Input.TextArea
                id="lifecycle-reason"
                rows={3}
                maxLength={500}
                showCount
                placeholder="Add an optional note to include in the notification email..."
                value={lifecycleReason}
                onChange={(e) => setLifecycleReason(e.target.value)}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Reply to Contact Message Modal */}
      <Modal
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <MailOutlined style={{ color: "var(--primary-color)" }} />
            Reply to Contact Message
          </span>
        }
        open={Boolean(replyTarget)}
        onCancel={() => {
          if (sendingReply) return;
          setReplyTarget(null);
          setReplySubject("");
          setReplyBody("");
        }}
        footer={[
          <Button
            key="cancel"
            disabled={sendingReply}
            onClick={() => {
              setReplyTarget(null);
              setReplySubject("");
              setReplyBody("");
            }}
          >
            Cancel
          </Button>,
          <Button
            key="send"
            type="primary"
            icon={<SendOutlined />}
            loading={sendingReply}
            disabled={!replyBody.trim()}
            onClick={handleSendContactReply}
          >
            Send Email Reply
          </Button>,
        ]}
        width={580}
      >
        {replyTarget && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="admin-reply-quote">
              <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>
                To: <span style={{ color: "var(--text-primary)" }}>{replyTarget.name}</span> ({replyTarget.email})
              </div>
              <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)", fontStyle: "italic", whiteSpace: "pre-wrap" }}>
                &ldquo;{replyTarget.message}&rdquo;
              </p>
            </div>
            <div>
              <label
                htmlFor="reply-subject"
                style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: 6, color: "var(--text-secondary)" }}
              >
                Email Subject
              </label>
              <Input
                id="reply-subject"
                value={replySubject}
                onChange={(e) => setReplySubject(e.target.value)}
                placeholder="Re: Your Inquiry — ExpensePro Support"
                maxLength={160}
              />
            </div>
            <div>
              <label
                htmlFor="reply-body"
                style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: 6, color: "var(--text-secondary)" }}
              >
                Your Reply Message
              </label>
              <Input.TextArea
                id="reply-body"
                rows={5}
                maxLength={3000}
                showCount
                placeholder="Write a helpful response to the user..."
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Admin Session Expired / Refresh Token Prompt Modal */}
      <AdminSessionModal
        open={sessionExpiredOpen}
        admin={currentAdmin}
        onRefreshed={handleSessionRefreshed}
        onLogout={(reason) => performAdminLogout(reason, "/admin/login")}
      />

      {/* Admin 2FA Setup / Regenerate / Disable Modal */}
      <AdminTwoFactorModal
        open={Boolean(tfaModalMode)}
        mode={tfaModalMode || "setup"}
        onClose={() => setTfaModalMode(null)}
        onSuccess={() => {
          fetchTwoFactorStatus();
          fetchAdminRequests();
        }}
        getAdminSession={getAdminSession}
        onUnauthorized={handleUnauthorized}
        adminEmail={adminProfile?.email || currentAdmin?.email || ""}
      />

      {/* Super Admin Reset 2FA Confirmation Modal */}
      <Modal
        title={
          <span style={{ color: "#d97706" }}>
            <ExclamationCircleOutlined style={{ marginRight: 8 }} />
            Reset Two-Factor Authentication
          </span>
        }
        open={Boolean(resetTfaTarget)}
        onCancel={() => {
          if (resettingTfa) return;
          setResetTfaTarget(null);
          setResetTfaReason("");
        }}
        footer={[
          <Button
            key="cancel"
            disabled={resettingTfa}
            onClick={() => {
              setResetTfaTarget(null);
              setResetTfaReason("");
            }}
          >
            Cancel
          </Button>,
          <Button
            key="confirm"
            type="primary"
            danger
            loading={resettingTfa}
            onClick={handleConfirmReset2FA}
          >
            Reset 2FA &amp; Notify Admin
          </Button>,
        ]}
        width={480}
      >
        {resetTfaTarget && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ margin: 0, color: "var(--text-primary)" }}>
              Reset Authenticator App (TOTP) and invalidate all backup recovery codes for{" "}
              <strong>{resetTfaTarget.name}</strong> ({resetTfaTarget.email})? They will verify
              via Email OTP on next login and can re-enroll a new device.
            </p>
            <div>
              <label
                htmlFor="reset-tfa-reason"
                style={{ display: "block", fontSize: "0.84rem", fontWeight: 600, marginBottom: 6, color: "var(--text-secondary)" }}
              >
                Reason / Note (Optional)
              </label>
              <Input.TextArea
                id="reset-tfa-reason"
                rows={3}
                maxLength={300}
                showCount
                placeholder="e.g., Lost phone verified over call."
                value={resetTfaReason}
                onChange={(e) => setResetTfaReason(e.target.value)}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* C1 — Privacy-Safe User 360° Summary Drawer */}
      <User360Drawer
        userId={user360Id}
        open={Boolean(user360Id)}
        onClose={() => setUser360Id(null)}
        isSuperAdmin={isSuperAdmin}
        onStatusChanged={fetchDashboardData}
      />

      {/* C3 — Admin Global Command Palette (Ctrl+K) */}
      <AdminCommandPalette
        open={cmdkOpen}
        onClose={() => setCmdkOpen(false)}
        onNavigateTab={(tab) => {
          if (tab === "profile") {
            handleViewProfile();
          } else {
            setActiveTab(tab);
          }
        }}
        isSuperAdmin={isSuperAdmin}
        onToggleTheme={toggleTheme}
      />
    </div>
  );
};

export default AdminDashboard;
