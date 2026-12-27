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
  DashboardOutlined,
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
import PhoneNumberInput, { parsePhoneValue } from "../../components/common/PhoneNumberInput";
import ThemeToggle from "../../components/common/ThemeToggle";
import ProfileCircleIcon from "../../components/common/ProfileCircleIcon";
import AnnouncementsPanel from "./AnnouncementsPanel";
import SelectedAnnouncementPanel from "./SelectedAnnouncementPanel";
import AdminTwoFactorModal from "./AdminTwoFactorModal";
import "./AdminDashboard.css";

const PROVIDER_COLORS = ["#2563eb", "#059669"];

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
  const [isProfileModalVisible, setIsProfileModalVisible] = useState(false);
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
  const [tempPhoneNumber, setTempPhoneNumber] = useState("");
  const [phoneOTPCooldown, setPhoneOTPCooldown] = useState(0);

  // Contact Inbox reply & filter states
  const [messageFilter, setMessageFilter] = useState("ALL"); // "ALL" | "OPEN" | "REPLIED"
  const [replyTarget, setReplyTarget] = useState(null);
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Mobile hamburger drawer state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const adminContentRef = useRef(null);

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
  const { isDark } = useTheme();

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

  const handleUnauthorized = useCallback(() => {
    localStorage.removeItem("admin");
    message.error("Admin session expired. Please sign in again.");
    navigate("/admin/login");
  }, [navigate]);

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
        activeTab === "selected-announcement")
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
      Phone: u.phone || "Not Provided",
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
      return contactMessages.filter((m) => (m.status || "OPEN") !== "REPLIED");
    }
    if (messageFilter === "REPLIED") {
      return contactMessages.filter((m) => m.status === "REPLIED");
    }
    return contactMessages;
  }, [contactMessages, messageFilter]);

  const openMessagesCount = useMemo(
    () => contactMessages.filter((m) => (m.status || "OPEN") !== "REPLIED").length,
    [contactMessages]
  );
  const repliedMessagesCount = contactMessages.length - openMessagesCount;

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
        setIsProfileModalVisible(true);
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
    const parsed = parsePhoneValue(phoneValue, "+91");
    if (!parsed.number) {
      message.warning("Please enter a valid mobile number.");
      return;
    }
    setTempPhoneNumber(parsed.fullNumber);
    setPhoneOTPModalVisible(true);
    setPhoneOTPSent(false);
    setPhoneOTP("");
    setPhoneOTPError(null);
  };

  const handleSendAdminPhoneOTP = async () => {
    const admin = getAdminSession();
    if (!admin) return handleUnauthorized();
    const parsed = parsePhoneValue(tempPhoneNumber, "+91");
    try {
      setSendingPhoneOTP(true);
      setPhoneOTPError(null);
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/admin/send-phone-otp`,
        { phoneNumber: parsed.fullNumber || tempPhoneNumber, phoneCountryCode: parsed.countryCode },
        { headers: { Authorization: `Bearer ${admin.token}` } }
      );
      if (data.status === "success") {
        setPhoneOTPSent(true);
        setPhoneOTPCooldown(data.cooldownSeconds || 60);
        message.success("OTP sent successfully!");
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
    localStorage.removeItem("admin");
    message.success("Logged out from Admin Dashboard.");
    navigate("/");
  };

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
      width: 90,
      render: (_, record) => (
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
      ),
    },
  ];

  const requestColumns = [
    {
      title: "Applicant / Admin",
      key: "applicant",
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
      width: 140,
      render: (p) => (p && p !== "Not Provided" ? p : <Tag>Not Provided</Tag>),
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
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}>
          <Spin size="large" tip="Loading admin console..." />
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

      {/* Header */}
      <header className="admin-dashboard-header">
        <div className="admin-header-content">
          <div className="admin-header-left">
            <DashboardOutlined className="admin-header-icon" />
            <div className="admin-header-text">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h1 className="admin-header-title">Admin Console</h1>
                <span className={`admin-role-badge ${isSuperAdmin ? "super" : "standard"}`}>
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
              <p className="admin-header-subtitle">ExpensePro Management &amp; Oversight</p>
            </div>
          </div>

          {/* Desktop Controls */}
          <div className="admin-header-buttons">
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

      {/* Mobile Slide-Down Admin Drawer */}
      <div
        className={`admin-mobile-drawer ${mobileMenuOpen ? "open" : ""}`}
        aria-hidden={!mobileMenuOpen}
      >
        <div className="admin-mobile-drawer-inner">
          <div className="admin-mobile-section-label">Console Sections</div>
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
          {isSuperAdmin && (
            <>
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
            className="admin-mobile-nav-item"
            onClick={() => { setMobileMenuOpen(false); handleRefreshAll(); }}
          >
            <span><ReloadOutlined /> Refresh Data</span>
          </button>
          <button
            type="button"
            className="admin-mobile-nav-item"
            onClick={() => { setMobileMenuOpen(false); handleViewProfile(); }}
          >
            <span><ProfileOutlined /> Admin Profile</span>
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
          <button
            type="button"
            className="admin-mobile-nav-item danger"
            onClick={() => { setMobileMenuOpen(false); setIsLogoutModalVisible(true); }}
          >
            <span><LogoutOutlined /> Logout</span>
          </button>
        </div>
      </div>

      <div className="admin-dashboard-content" ref={adminContentRef}>
        <div className="admin-dashboard-container">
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
                  <span className="admin-kpi-label"><UserOutlined /> Total Users</span>
                  <span className="admin-kpi-val">{summaryStats.totalUsers}</span>
                  <span className="admin-kpi-sub">
                    {summaryStats.emailUsers} Email &bull; {summaryStats.googleUsers} Google
                  </span>
                </div>
                <div className="admin-kpi-tile">
                  <span className="admin-kpi-label"><CheckCircleOutlined /> Verified Rate</span>
                  <span className="admin-kpi-val">{verifiedRate}%</span>
                  <span className="admin-kpi-sub">
                    {summaryStats.verifiedUsers} verified &bull; {summaryStats.unverifiedUsers} pending
                  </span>
                </div>
                <div className="admin-kpi-tile">
                  <span className="admin-kpi-label"><SwapOutlined /> Transactions</span>
                  <span className="admin-kpi-val">{summaryStats.transactionCount}</span>
                  <span className="admin-kpi-sub">Total platform entries</span>
                </div>
                <div className="admin-kpi-tile" title={formatUSD(summaryStats.totalIncome)}>
                  <span className="admin-kpi-label"><ArrowUpOutlined /> Total Income</span>
                  <span className="admin-kpi-val positive">
                    {formatCompactUSD(summaryStats.totalIncome)}
                  </span>
                  <span className="admin-kpi-sub">{formatUSD(summaryStats.totalIncome)}</span>
                </div>
                <div className="admin-kpi-tile" title={formatUSD(summaryStats.totalExpense)}>
                  <span className="admin-kpi-label"><ArrowDownOutlined /> Total Expense</span>
                  <span className="admin-kpi-val negative">
                    {formatCompactUSD(summaryStats.totalExpense)}
                  </span>
                  <span className="admin-kpi-sub">{formatUSD(summaryStats.totalExpense)}</span>
                </div>
                <div className="admin-kpi-tile" title={formatUSD(summaryStats.totalTurnover)}>
                  <span className="admin-kpi-label"><DollarOutlined /> Total Turnover</span>
                  <span className="admin-kpi-val">
                    {formatCompactUSD(summaryStats.totalTurnover)}
                  </span>
                  <span className="admin-kpi-sub">{formatUSD(summaryStats.totalTurnover)}</span>
                </div>
              </div>

              {/* Charts Row */}
              <div className="admin-charts-row">
                <Card className="admin-panel-card" title="Users by Sign-In Provider">
                  <ResponsiveContainer width="100%" height={220}>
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
                  <ResponsiveContainer width="100%" height={240}>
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
                        formatter={(v) => `${formatCompactUSD(v)} (${formatUSD(v)})`}
                        contentStyle={{
                          background: isDark ? "#11151c" : "#fff",
                          borderColor: isDark ? "#242c3a" : "#e2e8f0",
                          borderRadius: 10,
                          color: isDark ? "#e6e8eb" : "#0f172a",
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
                      style={{ width: 250 }}
                    />
                    <Select
                      value={providerFilter}
                      onChange={setProviderFilter}
                      style={{ width: 130 }}
                    >
                      <Select.Option value="ALL">All Providers</Select.Option>
                      <Select.Option value="EMAIL">Email</Select.Option>
                      <Select.Option value="GOOGLE">Google</Select.Option>
                    </Select>
                    <Select
                      value={verifiedFilter}
                      onChange={setVerifiedFilter}
                      style={{ width: 130 }}
                    >
                      <Select.Option value="ALL">All Status</Select.Option>
                      <Select.Option value="VERIFIED">Verified</Select.Option>
                      <Select.Option value="UNVERIFIED">Unverified</Select.Option>
                    </Select>
                    <Button icon={<ExportOutlined />} onClick={exportUsersExcel}>
                      Export
                    </Button>
                  </div>
                </div>
                <Table
                  columns={userColumns}
                  dataSource={filteredUsers}
                  rowKey="userId"
                  scroll={{ x: 900 }}
                  pagination={{
                    pageSize: 10,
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
                scroll={{ x: 960 }}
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
                scroll={{ x: 900 }}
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
                      className={`admin-filter-pill ${messageFilter === "REPLIED" ? "active" : ""}`}
                      onClick={() => setMessageFilter("REPLIED")}
                    >
                      Replied ({repliedMessagesCount})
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
                              <Tag color={isReplied ? "success" : "processing"} style={{ margin: 0 }}>
                                {isReplied ? "Replied" : "Open"}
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
            <div className="admin-modal-tile"><span><PhoneOutlined /> Phone</span><strong>{selectedUser.phone || "Not Provided"}</strong></div>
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

      {/* Admin Profile Modal */}
      <Modal
        title={<span><ProfileOutlined style={{ marginRight: 8 }} />Admin Profile</span>}
        open={isProfileModalVisible}
        onCancel={() => {
          setIsProfileModalVisible(false);
          setIsEditingPhone(false);
          setIsEditingName(false);
          setNameError(null);
        }}
        footer={[
          <Button
            key="close"
            onClick={() => {
              setIsProfileModalVisible(false);
              setIsEditingPhone(false);
              setIsEditingName(false);
              setNameError(null);
            }}
          >
            Close
          </Button>,
        ]}
        width={680}
        className="admin-profile-modal"
      >
        {adminProfile && (
          <>
            <div className="admin-profile-hero">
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
                </div>
              </div>
            </div>
            <div className="admin-modal-grid">
            <div className="admin-modal-tile">
              <span>Name</span>
              {isEditingName ? (
                <div style={{ marginTop: 6 }}>
                  <Input
                    value={nameValue}
                    onChange={(e) => {
                      setNameValue(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    onPressEnter={handleSaveAdminName}
                    placeholder="Enter full name"
                    maxLength={60}
                    size="small"
                    disabled={savingName}
                    autoFocus
                  />
                  {nameError && (
                    <span
                      style={{
                        display: "block",
                        marginTop: 4,
                        fontSize: "0.74rem",
                        color: "var(--danger-color)",
                      }}
                    >
                      {nameError}
                    </span>
                  )}
                  <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                    <Button
                      type="primary"
                      size="small"
                      loading={savingName}
                      onClick={handleSaveAdminName}
                    >
                      Save
                    </Button>
                    <Button
                      size="small"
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
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong>{adminProfile.name}</strong>
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, height: "auto" }}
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
            <div className="admin-modal-tile"><span>Email</span><strong>{adminProfile.email}</strong></div>
            <div className="admin-modal-tile">
              <span>Role</span>
              <Tag color={adminProfile.role === "SUPER_ADMIN" ? "gold" : "geekblue"} icon={adminProfile.role === "SUPER_ADMIN" ? <CrownOutlined /> : <SafetyCertificateOutlined />} style={{ width: "fit-content" }}>
                {adminProfile.role === "SUPER_ADMIN" ? "Super Admin" : "Admin"}
              </Tag>
            </div>
            <div className="admin-modal-tile"><span>Status</span><Tag color={adminProfile.isActive ? "success" : "error"} style={{ width: "fit-content" }}>{adminProfile.isActive ? "Active" : "Inactive"}</Tag></div>
            <div className="admin-modal-tile full">
              <span><PhoneOutlined /> Phone Number</span>
              {isEditingPhone ? (
                <div style={{ marginTop: 8 }}>
                  <PhoneNumberInput
                    value={phoneValue}
                    onChange={(val) => setPhoneValue(val)}
                    defaultCountryCode={adminProfile.phoneCountryCode || "+91"}
                    size="large"
                  />
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <Button type="primary" size="small" onClick={handleUpdatePhone}>Verify with OTP</Button>
                    <Button size="small" onClick={() => setIsEditingPhone(false)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div>
                    <strong>{adminProfile.phone !== "Not Provided" ? adminProfile.phone : "Not Provided"}</strong>{" "}
                    {adminProfile.phone !== "Not Provided" && (
                      <Tag color={adminProfile.isPhoneVerified ? "success" : "warning"}>
                        {adminProfile.isPhoneVerified ? "Verified" : "Unverified"}
                      </Tag>
                    )}
                  </div>
                  <Button type="link" size="small" onClick={() => {
                    setIsEditingPhone(true);
                    setPhoneValue(adminProfile.phone !== "Not Provided" ? adminProfile.phone : "");
                  }}>
                    {adminProfile.phone !== "Not Provided" ? "Edit" : "Add"}
                  </Button>
                </div>
              )}
            </div>
            <div className="admin-modal-tile full">
              <span><SafetyCertificateOutlined /> Two-Factor Authentication (2FA)</span>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 6 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Tag color={twoFactorStatus.totpEnabled ? "success" : "warning"} style={{ margin: 0 }}>
                      {twoFactorStatus.totpEnabled
                        ? "Authenticator App (TOTP) Active"
                        : "Email OTP Only (Upgrade Recommended)"}
                    </Tag>
                    {twoFactorStatus.totpEnabled && (
                      <Tag color={twoFactorStatus.backupCodesRemaining <= 2 ? "error" : "blue"} style={{ margin: 0 }}>
                        {twoFactorStatus.backupCodesRemaining}/{twoFactorStatus.backupCodesTotal} Backup Codes Left
                      </Tag>
                    )}
                  </div>
                  <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                    {twoFactorStatus.totpEnabled
                      ? "Offline TOTP codes protect this account even if email is compromised."
                      : "Enable Google Authenticator, Microsoft Authenticator, or Authy + 10 backup codes."}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {!twoFactorStatus.totpEnabled ? (
                    <Button
                      type="primary"
                      size="small"
                      icon={<SafetyCertificateOutlined />}
                      onClick={() => setTfaModalMode("setup")}
                    >
                      Enable Authenticator App
                    </Button>
                  ) : (
                    <>
                      <Button
                        size="small"
                        onClick={() => setTfaModalMode("regenerate")}
                      >
                        Regenerate Backup Codes
                      </Button>
                      <Button
                        danger
                        size="small"
                        onClick={() => setTfaModalMode("disable")}
                      >
                        Disable TOTP
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="admin-modal-tile"><span>Created</span><strong>{moment(adminProfile.createdAt).format("DD MMM YYYY")}</strong></div>
            {adminProfile.lastLogin && (
              <div className="admin-modal-tile"><span>Last Login</span><strong>{moment(adminProfile.lastLogin).format("DD MMM YYYY, HH:mm")}</strong></div>
            )}
            </div>
          </>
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
              <p>We will send a 6-digit OTP to <strong>{tempPhoneNumber}</strong>.</p>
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
              <p>Enter the 6-digit OTP sent to <strong>{tempPhoneNumber}</strong>:</p>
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
    </div>
  );
};

export default AdminDashboard;
