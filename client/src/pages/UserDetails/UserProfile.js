import React, { useEffect, useState } from "react";
import Layout from "../../components/Layout/Layout";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getResponseError } from "../../utils/getResponseError";
import { message, Card, Tag, Button, Input, Select, Spin, Alert, Modal, Form, Progress, Popconfirm, Switch } from "antd";
import {
  UserOutlined,
  MailOutlined,
  PhoneOutlined,
  HomeOutlined,
  CalendarOutlined,
  TrophyOutlined,
  ManOutlined,
  WomanOutlined,
  EditOutlined,
  CheckOutlined,
  CloseOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  PlusOutlined,
  LockOutlined,
  ExclamationCircleOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
  UndoOutlined,
  QrcodeOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import moment from "moment";
import OTPInput from "../../components/OTPInput";
import PhoneNumberInput, { parsePhoneValue, validatePhoneValue, formatPhoneDisplay } from "../../components/common/PhoneNumberInput";
import OtpChannelSelector, { usePhoneOtpConfig } from "../../components/common/OtpChannelSelector";
import CurrencyPreferencesCard from "../../components/common/CurrencyPreferencesCard";
import PushNotificationsCard from "../../components/common/PushNotificationsCard";
import "./UserProfile.css";

const { Option } = Select;

const UserProfile = () => {
  const [userData, setUserData] = useState({
    name: "",
    email: "",
    phoneNumber: "",
    isPhoneVerified: false,
    upiId: "",
    address: "",
    birthDate: "",
    favouriteSport: "",
    gender: "Male",
    isVerified: false,
    secondaryEmail: null,
    isSecondaryEmailVerified: false,
    createdAt: null,
  });

  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [editingUpi, setEditingUpi] = useState(false);
  const [upiInput, setUpiInput] = useState("");
  const [savingUpi, setSavingUpi] = useState(false);

  const handleSaveUpiId = async () => {
    const clean = upiInput.trim().toLowerCase();
    const upiRegex = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
    if (clean && !upiRegex.test(clean)) {
      message.error("Enter a valid UPI ID (e.g. yourname@okaxis or 9876543210@ybl).");
      return;
    }
    try {
      setSavingUpi(true);
      const token = JSON.parse(localStorage.getItem("user") || "{}").token;
      const { data } = await axios.put(
        `${BASE_URL}/api/v1/users/upi-id`,
        { upiId: clean },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data?.status === "success") {
        setUserData((prev) => ({ ...prev, upiId: data.upiId || "" }));
        setEditingUpi(false);
        message.success(data.message);
      }
    } catch (err) {
      message.error(getResponseError(err) || "Failed to save UPI ID.");
    } finally {
      setSavingUpi(false);
    }
  };
  const [userUpdateError, setUserUpdateError] = useState(null);
  const [editingField, setEditingField] = useState(null);
  const [editValues, setEditValues] = useState({});
  
  // Phone OTP states
  const [phoneOTPModalVisible, setPhoneOTPModalVisible] = useState(false);
  const [phoneOTPSent, setPhoneOTPSent] = useState(false);
  const [sendingPhoneOTP, setSendingPhoneOTP] = useState(false);
  const [verifyingPhoneOTP, setVerifyingPhoneOTP] = useState(false);
  const [phoneOTP, setPhoneOTP] = useState("");
  const [phoneOTPError, setPhoneOTPError] = useState(null);
  const otpConfig = usePhoneOtpConfig();
  const [phoneOTPChannel, setPhoneOTPChannel] = useState("whatsapp");
  const [phoneOTPSentChannel, setPhoneOTPSentChannel] = useState("whatsapp");
  const [phoneOTPFallbackUsed, setPhoneOTPFallbackUsed] = useState(false);
  const [tempPhoneNumber, setTempPhoneNumber] = useState("");
  const [phoneOTPCooldown, setPhoneOTPCooldown] = useState(0);

  // Tick down phone OTP resend cooldown timer
  useEffect(() => {
    if (phoneOTPCooldown <= 0) return;
    const timer = setInterval(() => {
      setPhoneOTPCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [phoneOTPCooldown]);

  // Secondary Email states
  const [secondaryEmailModalVisible, setSecondaryEmailModalVisible] = useState(false);
  const [secondaryEmailOTPSent, setSecondaryEmailOTPSent] = useState(false);
  const [sendingSecondaryEmailOTP, setSendingSecondaryEmailOTP] = useState(false);
  const [verifyingSecondaryEmailOTP, setVerifyingSecondaryEmailOTP] = useState(false);
  const [secondaryEmailOTP, setSecondaryEmailOTP] = useState("");
  const [secondaryEmailOTPError, setSecondaryEmailOTPError] = useState(null);
  const [tempSecondaryEmail, setTempSecondaryEmail] = useState("");
  const [removingSecondaryEmail, setRemovingSecondaryEmail] = useState(false);
  const [removeEmailModalVisible, setRemoveEmailModalVisible] = useState(false);
  const [isGoogleUser, setIsGoogleUser] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState(null);
  const [passwordForm] = Form.useForm();
  // Account deletion (7-day grace period) states
  const [deletionRequest, setDeletionRequest] = useState(null);
  const [deletionModalVisible, setDeletionModalVisible] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deletionConfirmText, setDeletionConfirmText] = useState("");
  const [deletionReason, setDeletionReason] = useState("");
  const [submittingDeletion, setSubmittingDeletion] = useState(false);
  const [cancellingDeletion, setCancellingDeletion] = useState(false);
  const [deletionError, setDeletionError] = useState(null);
  // Email notification preferences (product updates opt-in/out)
  const [productUpdatesEnabled, setProductUpdatesEnabled] = useState(true);
  const [updatingEmailPref, setUpdatingEmailPref] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(
    searchParams.get("tab") === "security" ? "security" : "details"
  );

  const navigate = useNavigate();

  useEffect(() => {
    setActiveTab(searchParams.get("tab") === "security" ? "security" : "details");
  }, [searchParams]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    if (tab === "security") {
      setSearchParams({ tab: "security" }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const isFilled = (val) => val && String(val).trim() !== "" && val !== "Not Provided";
  const profileCompletionFields = [
    userData.name,
    userData.email,
    userData.phoneNumber,
    userData.birthDate,
    userData.address,
    userData.favouriteSport,
    userData.gender,
  ];
  const completionPercent = Math.round(
    (profileCompletionFields.filter(isFilled).length / profileCompletionFields.length) * 100
  );
  const initials = userData.name
    ? userData.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("")
    : "U";

  useEffect(() => {
    const fetchUserDetails = async () => {
      try {
        setLoading(true);
        setUserUpdateError(null);

        const response = await axios.get(
          `${BASE_URL}/api/v1/users/logged-user`,
          {
            headers: {
              Authorization: `Bearer ${
                JSON.parse(localStorage.getItem("user")).token
              }`,
            },
          }
        );

        setUserData((prev) => ({
          ...prev,
          ...response.data.user,
          gender: response.data.user.gender ?? prev.gender,
        }));

        // Check if user is a Google auth user
        const user = JSON.parse(localStorage.getItem("user"));
        if (user && user.registeredWith === "GOOGLE") {
          setIsGoogleUser(true);
        }

        // Fetch any pending account deletion request
        try {
          const delRes = await axios.get(
            `${BASE_URL}/api/v1/users/account-deletion-status`,
            {
              headers: {
                Authorization: `Bearer ${user.token}`,
              },
            }
          );
          setDeletionRequest(delRes.data?.deletionRequest || null);
        } catch {
          setDeletionRequest(null);
        }

        // Fetch product-update email preference
        try {
          const prefRes = await axios.get(
            `${BASE_URL}/api/v1/users/email-preferences`,
            {
              headers: {
                Authorization: `Bearer ${user.token}`,
              },
            }
          );
          if (typeof prefRes.data?.productUpdatesEnabled === "boolean") {
            setProductUpdatesEnabled(prefRes.data.productUpdatesEnabled);
          }
        } catch {
          // keep default true
        }

        setLoading(false);
      } catch (error) {
        setLoading(false);
        setUserUpdateError(getResponseError(error));
        message.error(
          "Something went wrong in fetching user details. Please try again."
        );
      }
    };

    fetchUserDetails();
  }, []);

  const handleEdit = (field, value) => {
    setEditingField(field);
    // If value is "Not Provided", start with empty string for better editing experience
    const editValue = (value && value !== "Not Provided") ? value : "";
    setEditValues({ [field]: editValue });
  };

  const handleCancelEdit = () => {
    setEditingField(null);
    setEditValues({});
  };

  const handleSaveField = async (field) => {
    // Special handling for phone number - requires OTP verification
    if (field === "phoneNumber") {
      const fieldValue = editValues[field]?.trim() || "";
      const phoneCheck = validatePhoneValue(fieldValue, userData.phoneCountryCode || "+91", { required: true });
      if (!phoneCheck.isValid) {
        message.warning(phoneCheck.error || "Please enter a valid phone number");
        return;
      }
      setTempPhoneNumber(phoneCheck.fullNumber);
      setPhoneOTPModalVisible(true);
      setPhoneOTPSent(false);
      setPhoneOTP("");
      setPhoneOTPError(null);
      return;
    }

    try {
      setUpdating(true);
      setUserUpdateError(null);

      // If the edited value is empty, set it to "Not Provided" for backend compatibility
      const fieldValue = editValues[field]?.trim() || "";
      const finalValue = fieldValue === "" ? "Not Provided" : fieldValue;

      const updatedData = {
        ...userData,
        [field]: finalValue,
      };

      await axios.post(
        `${BASE_URL}/api/v1/users/update-user-profile`,
        updatedData,
        {
          headers: {
            Authorization: `Bearer ${
              JSON.parse(localStorage.getItem("user")).token
            }`,
          },
        }
      );

      // Update local state
      setUserData(updatedData);

      // Update localStorage if name changed
      if (field === "name") {
        const user = JSON.parse(localStorage.getItem("user"));
        user.name = updatedData.name;
        localStorage.setItem("user", JSON.stringify(user));
      }

      setEditingField(null);
      setEditValues({});
      setUpdating(false);
      message.success(`${field.charAt(0).toUpperCase() + field.slice(1)} updated successfully!`);
    } catch (error) {
      setUpdating(false);
      setUserUpdateError(getResponseError(error));
      message.error("Failed to update profile. Please try again.");
    }
  };

  // Phone OTP Functions
  const handleSendPhoneOTP = async () => {
    try {
      setSendingPhoneOTP(true);
      setPhoneOTPError(null);

      const parsed = parsePhoneValue(tempPhoneNumber, userData.phoneCountryCode || "+91");
      const phoneCheck = validatePhoneValue(tempPhoneNumber, userData.phoneCountryCode || "+91", { required: true });
      if (!phoneCheck.isValid) {
        setSendingPhoneOTP(false);
        setPhoneOTPError(phoneCheck.error);
        return;
      }
      const channelToSend =
        parsed.countryCode && parsed.countryCode !== "+91" ? "whatsapp" : phoneOTPChannel;
      const response = await axios.post(
        `${BASE_URL}/api/v1/users/send-phone-otp-profile`,
        {
          phoneNumber: parsed.fullNumber || tempPhoneNumber,
          phoneCountryCode: parsed.countryCode,
          channel: channelToSend,
        },
        {
          headers: {
            Authorization: `Bearer ${
              JSON.parse(localStorage.getItem("user")).token
            }`,
          },
        }
      );

      if (response.data.status === "success") {
        const activeCh = response.data.channel || channelToSend;
        setPhoneOTPSent(true);
        setPhoneOTPSentChannel(activeCh);
        setPhoneOTPFallbackUsed(Boolean(response.data.fallbackUsed));
        setPhoneOTPCooldown(response.data.cooldownSeconds || 60);
        message.success(
          response.data.message ||
            `OTP sent successfully via ${activeCh === "whatsapp" ? "WhatsApp" : "SMS"}!`
        );
      }
    } catch (error) {
      const retryAfter = error.response?.data?.retryAfterSeconds;
      if (retryAfter && Number(retryAfter) > 0) {
        setPhoneOTPCooldown(Number(retryAfter));
      }
      const errMsg = getResponseError(error);
      setPhoneOTPError(errMsg);
      message.error(errMsg || "Failed to send OTP. Please try again.");
    } finally {
      setSendingPhoneOTP(false);
    }
  };

  const handleVerifyPhoneOTP = async () => {
    if (phoneOTP.length !== 6) {
      setPhoneOTPError("Please enter a valid 6-digit OTP");
      return;
    }

    try {
      setVerifyingPhoneOTP(true);
      setPhoneOTPError(null);

      const parsed = parsePhoneValue(tempPhoneNumber, userData.phoneCountryCode || "+91");
      const phoneCheck = validatePhoneValue(tempPhoneNumber, userData.phoneCountryCode || "+91", { required: true });
      if (!phoneCheck.isValid) {
        setSendingPhoneOTP(false);
        setPhoneOTPError(phoneCheck.error);
        return;
      }
      const response = await axios.post(
        `${BASE_URL}/api/v1/users/verify-phone-otp-profile`,
        {
          phoneNumber: parsed.fullNumber || tempPhoneNumber,
          phoneCountryCode: parsed.countryCode,
          otp: phoneOTP,
        },
        {
          headers: {
            Authorization: `Bearer ${
              JSON.parse(localStorage.getItem("user")).token
            }`,
          },
        }
      );

      if (response.data.status === "success") {
        // Update user data with normalized E.164 number and country code
        const updatedData = {
          ...userData,
          phoneNumber: response.data.phoneNumber || parsed.fullNumber || tempPhoneNumber,
          phoneCountryCode: response.data.phoneCountryCode || parsed.countryCode || "+91",
          isPhoneVerified: true,
        };
        setUserData(updatedData);
        
        // Close modal and reset states
        setPhoneOTPModalVisible(false);
        setPhoneOTPSent(false);
        setPhoneOTP("");
        setTempPhoneNumber("");
        setEditingField(null);
        setEditValues({});
        
        message.success("Phone number verified and updated successfully!");
      }
    } catch (error) {
      setPhoneOTPError(getResponseError(error));
      message.error("Invalid OTP. Please try again.");
    } finally {
      setVerifyingPhoneOTP(false);
    }
  };

  const handleCancelPhoneOTP = () => {
    setPhoneOTPModalVisible(false);
    setPhoneOTPSent(false);
    setPhoneOTP("");
    setTempPhoneNumber("");
    setPhoneOTPError(null);
    setEditingField(null);
    setEditValues({});
  };

  // Secondary Email Functions
  const handleAddSecondaryEmail = () => {
    setTempSecondaryEmail("");
    setSecondaryEmailModalVisible(true);
    setSecondaryEmailOTPSent(false);
    setSecondaryEmailOTP("");
    setSecondaryEmailOTPError(null);
  };

  const handleSendSecondaryEmailOTP = async () => {
    if (!tempSecondaryEmail || !tempSecondaryEmail.includes("@")) {
      setSecondaryEmailOTPError("Please enter a valid email address");
      return;
    }

    if (tempSecondaryEmail === userData.email) {
      setSecondaryEmailOTPError("Secondary email cannot be same as primary email");
      return;
    }

    try {
      setSendingSecondaryEmailOTP(true);
      setSecondaryEmailOTPError(null);

      const response = await axios.post(
        `${BASE_URL}/api/v1/users/send-secondary-email-otp`,
        { secondaryEmail: tempSecondaryEmail },
        {
          headers: {
            Authorization: `Bearer ${
              JSON.parse(localStorage.getItem("user")).token
            }`,
          },
        }
      );

      if (response.data.status === "success") {
        setSecondaryEmailOTPSent(true);
        message.success("OTP sent successfully to your secondary email!");
      }
    } catch (error) {
      setSecondaryEmailOTPError(getResponseError(error));
      message.error("Failed to send OTP. Please try again.");
    } finally {
      setSendingSecondaryEmailOTP(false);
    }
  };

  const handleVerifySecondaryEmailOTP = async () => {
    if (secondaryEmailOTP.length !== 6) {
      setSecondaryEmailOTPError("Please enter a valid 6-digit OTP");
      return;
    }

    try {
      setVerifyingSecondaryEmailOTP(true);
      setSecondaryEmailOTPError(null);

      const response = await axios.post(
        `${BASE_URL}/api/v1/users/verify-secondary-email-otp`,
        { secondaryEmail: tempSecondaryEmail, otp: secondaryEmailOTP },
        {
          headers: {
            Authorization: `Bearer ${
              JSON.parse(localStorage.getItem("user")).token
            }`,
          },
        }
      );

      if (response.data.status === "success") {
        // Update user data
        const updatedData = {
          ...userData,
          secondaryEmail: tempSecondaryEmail,
          isSecondaryEmailVerified: true,
        };
        setUserData(updatedData);
        
        // Close modal and reset states
        setSecondaryEmailModalVisible(false);
        setSecondaryEmailOTPSent(false);
        setSecondaryEmailOTP("");
        setTempSecondaryEmail("");
        
        message.success("Secondary email verified and added successfully!");
      }
    } catch (error) {
      setSecondaryEmailOTPError(getResponseError(error));
      message.error("Invalid OTP. Please try again.");
    } finally {
      setVerifyingSecondaryEmailOTP(false);
    }
  };

  const handleRemoveSecondaryEmailClick = () => {
    setRemoveEmailModalVisible(true);
  };

  const handleConfirmRemoveSecondaryEmail = async () => {
    try {
      setRemovingSecondaryEmail(true);

      const response = await axios.post(
        `${BASE_URL}/api/v1/users/remove-secondary-email`,
        {},
        {
          headers: {
            Authorization: `Bearer ${
              JSON.parse(localStorage.getItem("user")).token
            }`,
          },
        }
      );

      if (response.data.status === "success") {
        const updatedData = {
          ...userData,
          secondaryEmail: null,
          isSecondaryEmailVerified: false,
        };
        setUserData(updatedData);
        setRemoveEmailModalVisible(false);
        message.success("Secondary email removed successfully!");
      }
    } catch (error) {
      message.error("Failed to remove secondary email. Please try again.");
    } finally {
      setRemovingSecondaryEmail(false);
    }
  };

  const handleCancelRemoveEmail = () => {
    setRemoveEmailModalVisible(false);
  };

  // Change Password Functions
  const handleChangePasswordSubmit = async (values) => {
    try {
      if (values.newPassword.length < 8) {
        setPasswordChangeError("Password must be at least 8 characters long.");
        return;
      }
      if (values.newPassword !== values.confirmPassword) {
        setPasswordChangeError("Password and confirm password must match.");
        return;
      }
      if (values.newPassword === values.oldPassword) {
        setPasswordChangeError("New password must be different from old password.");
        return;
      }

      setChangingPassword(true);
      setPasswordChangeError(null);

      await axios.post(`${BASE_URL}/api/v1/users/change-password`, values, {
        headers: {
          Authorization: `Bearer ${
            JSON.parse(localStorage.getItem("user")).token
          }`,
        },
      });

      setChangingPassword(false);
      setPasswordChangeError(null);
      passwordForm.resetFields();
      message.success(
        "Password changed successfully. Redirecting to login..."
      );

      setTimeout(() => {
        localStorage.removeItem("user");
        navigate("/login");
      }, 2000);
    } catch (error) {
      setChangingPassword(false);
      setPasswordChangeError(getResponseError(error));
      message.error(getResponseError(error) || "Failed to change password.");
    }
  };

  const handleCancelSecondaryEmail = () => {
    setSecondaryEmailModalVisible(false);
    setSecondaryEmailOTPSent(false);
    setSecondaryEmailOTP("");
    setTempSecondaryEmail("");
    setSecondaryEmailOTPError(null);
  };

  // Account Deletion Functions (7-day grace period)
  const openDeletionModal = () => {
    setDeletionPassword("");
    setDeletionConfirmText("");
    setDeletionReason("");
    setDeletionError(null);
    setDeletionModalVisible(true);
  };

  const handleRequestAccountDeletion = async () => {
    try {
      if (!isGoogleUser && !deletionPassword) {
        setDeletionError("Please enter your current password to confirm.");
        return;
      }
      if (isGoogleUser && deletionConfirmText.trim().toUpperCase() !== "DELETE") {
        setDeletionError('Please type "DELETE" to confirm account deletion.');
        return;
      }

      setSubmittingDeletion(true);
      setDeletionError(null);

      const user = JSON.parse(localStorage.getItem("user"));
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/users/request-account-deletion`,
        {
          password: isGoogleUser ? "" : deletionPassword,
          confirmText: isGoogleUser ? deletionConfirmText.trim() : "",
          reason: deletionReason.trim(),
        },
        {
          headers: { Authorization: `Bearer ${user.token}` },
        }
      );

      if (data.status === "success") {
        setDeletionRequest(data.deletionRequest);
        setDeletionModalVisible(false);
        setDeletionPassword("");
        setDeletionConfirmText("");
        setDeletionReason("");
        message.success(data.message);
      }
    } catch (error) {
      const errMsg = getResponseError(error) || "Failed to request account deletion.";
      setDeletionError(errMsg);
      message.error(errMsg);
    } finally {
      setSubmittingDeletion(false);
    }
  };

  const handleToggleProductUpdates = async (checked) => {
    try {
      setUpdatingEmailPref(true);
      const user = JSON.parse(localStorage.getItem("user"));
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/users/email-preferences`,
        { productUpdatesEnabled: checked },
        {
          headers: { Authorization: `Bearer ${user.token}` },
        }
      );
      if (data.status === "success") {
        setProductUpdatesEnabled(Boolean(data.productUpdatesEnabled));
        message.success(data.message);
      }
    } catch (error) {
      message.error(getResponseError(error) || "Failed to update email preference.");
    } finally {
      setUpdatingEmailPref(false);
    }
  };

  const handleCancelAccountDeletion = async () => {
    try {
      setCancellingDeletion(true);
      const user = JSON.parse(localStorage.getItem("user"));
      const { data } = await axios.delete(
        `${BASE_URL}/api/v1/users/cancel-account-deletion`,
        {
          headers: { Authorization: `Bearer ${user.token}` },
        }
      );
      if (data.status === "success") {
        setDeletionRequest(null);
        message.success(data.message);
      }
    } catch (error) {
      message.error(getResponseError(error) || "Failed to cancel account deletion request.");
    } finally {
      setCancellingDeletion(false);
    }
  };

  const deletionDaysLeft = deletionRequest?.scheduledDeletionAt
    ? Math.max(
        0,
        Math.ceil(
          (new Date(deletionRequest.scheduledDeletionAt).getTime() - Date.now()) /
            (24 * 60 * 60 * 1000)
        )
      )
    : 0;

  const handleInputChange = (field, value) => {
    setEditValues({ [field]: value });
  };

  if (loading) {
    return (
      <Layout>
        <div className="user-profile-wrapper">
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
            <Spin size="large" tip="Loading profile..." />
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="user-profile-wrapper">
        <div className="user-profile-container">
          {/* Modern Profile Hero Banner */}
          <div className="profile-hero-card">
            <div className="profile-hero-left">
              <div className="profile-avatar-lg">{initials}</div>
              <div className="profile-hero-info">
                <div className="profile-hero-name-row">
                  <h1 className="profile-hero-name">{userData.name || "User"}</h1>
                  <Tag color={isGoogleUser ? "blue" : "purple"} style={{ margin: 0 }}>
                    {isGoogleUser ? "Google Account" : "Email & Password"}
                  </Tag>
                </div>
                <p className="profile-hero-email">
                  {userData.email}{" "}
                  <CheckCircleOutlined style={{ color: "#6ee7b7", marginLeft: 4 }} />
                </p>
                {userData.createdAt && (
                  <span className="profile-hero-meta">
                    Member since {moment(userData.createdAt).format("MMMM YYYY")}
                  </span>
                )}
              </div>
            </div>

            <div className="profile-hero-completion">
              <div className="profile-completion-top">
                <span>Profile Completion</span>
                <strong>{completionPercent}%</strong>
              </div>
              <Progress
                percent={completionPercent}
                showInfo={false}
                strokeColor="#6ee7b7"
                trailColor="rgba(255,255,255,0.22)"
                size="small"
              />
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="profile-tabs-bar" role="tablist" aria-label="Profile sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "details"}
              className={`profile-tab-btn ${activeTab === "details" ? "active" : ""}`}
              onClick={() => switchTab("details")}
            >
              <UserOutlined /> Personal Details
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "security"}
              className={`profile-tab-btn ${activeTab === "security" ? "active" : ""}`}
              onClick={() => switchTab("security")}
            >
              <SafetyCertificateOutlined /> Security &amp; Password
            </button>
          </div>

          <Card className="user-profile-card">
            {userUpdateError && (
              <Alert
                message={userUpdateError}
                type="error"
                showIcon
                closable
                onClose={() => setUserUpdateError(null)}
                style={{ marginBottom: "20px", borderRadius: 10 }}
              />
            )}

            <div
              className="user-profile-content"
              style={{ display: activeTab === "details" ? "block" : "none" }}
            >
              <div className="detail-section-horizontal">
                <div className="detail-row">
                  <div className="detail-item-horizontal">
                    <span className="detail-label">
                      <UserOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      Full Name
                    </span>
                    {editingField === "name" ? (
                      <div className="field-edit-section">
                        <Input
                          value={editValues.name !== undefined ? editValues.name : (userData.name && userData.name !== "Not Provided" ? userData.name : "")}
                          onChange={(e) => handleInputChange("name", e.target.value)}
                          placeholder="Enter full name"
                          prefix={<UserOutlined style={{ color: "#2563eb" }} />}
                          style={{ marginTop: "8px", marginBottom: "8px" }}
                          allowClear
                        />
                        <div className="field-edit-buttons">
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleSaveField("name")}
                            loading={updating}
                            style={{ marginRight: "8px" }}
                          >
                            Save
                          </Button>
                          <Button
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={handleCancelEdit}
                            disabled={updating}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="field-display-section">
                        <span className="detail-value">{userData.name || "Not Provided"}</span>
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleEdit("name", userData.name)}
                          style={{ marginLeft: "8px", padding: 0 }}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="detail-item-horizontal">
                    <span className="detail-label">
                      <MailOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      Email Address
                    </span>
                    <div className="field-display-section">
                      <span className="detail-value">{userData.email}</span>
                      <Tag color="green" style={{ marginLeft: "8px" }}>
                        <CheckCircleOutlined style={{ marginRight: 4 }} />
                        Verified
                      </Tag>
                    </div>
                  </div>
                </div>

                <div className="detail-row">
                  <div className="detail-item-horizontal">
                    <span className="detail-label">
                      <PhoneOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      Phone Number
                    </span>
                    {editingField === "phoneNumber" ? (
                      <div className="field-edit-section">
                        <PhoneNumberInput
                          value={editValues.phoneNumber !== undefined ? editValues.phoneNumber : (userData.phoneNumber && userData.phoneNumber !== "Not Provided" ? userData.phoneNumber : "")}
                          onChange={(val) => handleInputChange("phoneNumber", val)}
                          defaultCountryCode={userData.phoneCountryCode || "+91"}
                          size="large"
                        />
                        <div className="field-edit-buttons">
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleSaveField("phoneNumber")}
                            loading={updating}
                            disabled={
                              !validatePhoneValue(
                                editValues.phoneNumber !== undefined
                                  ? editValues.phoneNumber
                                  : userData.phoneNumber && userData.phoneNumber !== "Not Provided"
                                  ? userData.phoneNumber
                                  : "",
                                userData.phoneCountryCode || "+91",
                                { required: true }
                              ).isValid
                            }
                            style={{ marginRight: "8px" }}
                          >
                            Save
                          </Button>
                          <Button
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={handleCancelEdit}
                            disabled={updating}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="field-display-section">
                        <span className="detail-value" style={{ display: "inline-flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                          {userData.phoneNumber && userData.phoneNumber !== "Not Provided" 
                            ? (
                              <>
                                <span>{formatPhoneDisplay(userData.phoneNumber, userData.phoneCountryCode)}</span>
                                {userData.isPhoneVerified ? (
                                  <Tag color="green" style={{ margin: 0 }}>
                                    <CheckCircleOutlined style={{ marginRight: 4 }} />
                                    Verified
                                  </Tag>
                                ) : (
                                  <Tag color="orange" style={{ margin: 0 }}>
                                    <CloseCircleOutlined style={{ marginRight: 4 }} />
                                    Not Verified
                                  </Tag>
                                )}
                              </>
                            )
                            : <Tag color="default">Not Provided</Tag>}
                        </span>
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleEdit("phoneNumber", userData.phoneNumber)}
                          style={{ marginLeft: "8px", padding: 0 }}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="detail-item-horizontal">
                    <span className="detail-label">
                      <CalendarOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      Birth Date
                    </span>
                    {editingField === "birthDate" ? (
                      <div className="field-edit-section">
                        <Input
                          type="date"
                          value={editValues.birthDate !== undefined ? editValues.birthDate : (userData.birthDate && userData.birthDate !== "Not Provided" ? userData.birthDate : "")}
                          onChange={(e) => handleInputChange("birthDate", e.target.value)}
                          style={{ marginTop: "8px", marginBottom: "8px" }}
                        />
                        <div className="field-edit-buttons">
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleSaveField("birthDate")}
                            loading={updating}
                            style={{ marginRight: "8px" }}
                          >
                            Save
                          </Button>
                          <Button
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={handleCancelEdit}
                            disabled={updating}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="field-display-section">
                        <span className="detail-value">
                          {userData.birthDate && userData.birthDate !== "Not Provided"
                            ? moment(userData.birthDate).format("DD MMM YYYY")
                            : <Tag color="default">Not Provided</Tag>}
                        </span>
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleEdit("birthDate", userData.birthDate)}
                          style={{ marginLeft: "8px", padding: 0 }}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="detail-row">
                  <div className="detail-item-horizontal full-width">
                    <span className="detail-label">
                      <HomeOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      Address
                    </span>
                    {editingField === "address" ? (
                      <div className="field-edit-section">
                        <Input
                          value={editValues.address !== undefined ? editValues.address : (userData.address && userData.address !== "Not Provided" ? userData.address : "")}
                          onChange={(e) => handleInputChange("address", e.target.value)}
                          placeholder="Enter address"
                          prefix={<HomeOutlined style={{ color: "#2563eb" }} />}
                          style={{ marginTop: "8px", marginBottom: "8px" }}
                          allowClear
                        />
                        <div className="field-edit-buttons">
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleSaveField("address")}
                            loading={updating}
                            style={{ marginRight: "8px" }}
                          >
                            Save
                          </Button>
                          <Button
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={handleCancelEdit}
                            disabled={updating}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="field-display-section">
                        <span className="detail-value">
                          {userData.address && userData.address !== "Not Provided"
                            ? userData.address
                            : <Tag color="default">Not Provided</Tag>}
                        </span>
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleEdit("address", userData.address)}
                          style={{ marginLeft: "8px", padding: 0 }}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="detail-row">
                  <div className="detail-item-horizontal">
                    <span className="detail-label">
                      <TrophyOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      Favorite Sport
                    </span>
                    {editingField === "favouriteSport" ? (
                      <div className="field-edit-section">
                        <Input
                          value={editValues.favouriteSport !== undefined ? editValues.favouriteSport : (userData.favouriteSport && userData.favouriteSport !== "Not Provided" ? userData.favouriteSport : "")}
                          onChange={(e) => handleInputChange("favouriteSport", e.target.value)}
                          placeholder="Enter favorite sport"
                          prefix={<TrophyOutlined style={{ color: "#2563eb" }} />}
                          style={{ marginTop: "8px", marginBottom: "8px" }}
                          allowClear
                        />
                        <div className="field-edit-buttons">
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleSaveField("favouriteSport")}
                            loading={updating}
                            style={{ marginRight: "8px" }}
                          >
                            Save
                          </Button>
                          <Button
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={handleCancelEdit}
                            disabled={updating}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="field-display-section">
                        <span className="detail-value">
                          {userData.favouriteSport && userData.favouriteSport !== "Not Provided"
                            ? <Tag color="green">{userData.favouriteSport}</Tag>
                            : <Tag color="default">Not Provided</Tag>}
                        </span>
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleEdit("favouriteSport", userData.favouriteSport)}
                          style={{ marginLeft: "8px", padding: 0 }}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="detail-item-horizontal">
                    <span className="detail-label">
                      {userData.gender === "Male" ? (
                        <ManOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      ) : userData.gender === "Female" ? (
                        <WomanOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      ) : (
                        <UserOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                      )}
                      Gender
                    </span>
                    {editingField === "gender" ? (
                      <div className="field-edit-section">
                        <Select
                          value={editValues.gender !== undefined ? editValues.gender : (userData.gender || "Male")}
                          onChange={(value) => handleInputChange("gender", value)}
                          style={{ width: "100%", marginTop: "8px", marginBottom: "8px" }}
                        >
                          <Option value="Male">Male</Option>
                          <Option value="Female">Female</Option>
                          <Option value="Prefer not to say">Prefer not to say</Option>
                        </Select>
                        <div className="field-edit-buttons">
                          <Button
                            type="primary"
                            size="small"
                            icon={<CheckOutlined />}
                            onClick={() => handleSaveField("gender")}
                            loading={updating}
                            style={{ marginRight: "8px" }}
                          >
                            Save
                          </Button>
                          <Button
                            size="small"
                            icon={<CloseOutlined />}
                            onClick={handleCancelEdit}
                            disabled={updating}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="field-display-section">
                        <span className="detail-value">
                          <Tag color="purple">{userData.gender || "Not Provided"}</Tag>
                        </span>
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleEdit("gender", userData.gender)}
                          style={{ marginLeft: "8px", padding: 0 }}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="detail-row">
                  <div className="detail-item-horizontal full-width">
                    <span className="detail-label">
                      <QrcodeOutlined style={{ marginRight: 8, color: "#10b981" }} />
                      UPI ID (Group Settlements)
                    </span>
                    {editingUpi ? (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", width: "100%", marginTop: 6 }}>
                        <Input
                          value={upiInput}
                          onChange={(e) => setUpiInput(e.target.value)}
                          placeholder="e.g. name@okaxis or 9876543210@ybl"
                          style={{ maxWidth: 280 }}
                          onPressEnter={handleSaveUpiId}
                          disabled={savingUpi}
                        />
                        <Button
                          type="primary"
                          size="small"
                          icon={<CheckOutlined />}
                          loading={savingUpi}
                          disabled={
                            upiInput.trim().length > 0 &&
                            !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(upiInput.trim())
                          }
                          onClick={handleSaveUpiId}
                        >
                          Save
                        </Button>
                        <Button
                          size="small"
                          icon={<CloseOutlined />}
                          disabled={savingUpi}
                          onClick={() => {
                            setEditingUpi(false);
                            setUpiInput(userData.upiId || "");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        {userData.upiId ? (
                          <span className="detail-value" style={{ fontWeight: 600 }}>
                            {userData.upiId}
                          </span>
                        ) : (
                          <Tag color="default" style={{ margin: 0 }}>Not added (Optional)</Tag>
                        )}
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => {
                            setUpiInput(userData.upiId || "");
                            setEditingUpi(true);
                          }}
                          style={{ padding: 0 }}
                        >
                          {userData.upiId ? "Edit" : "Add"}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {userData.createdAt && (
                  <div className="detail-row">
                    <div className="detail-item-horizontal full-width">
                      <span className="detail-label">
                        <CalendarOutlined style={{ marginRight: 8, color: "#2563eb" }} />
                        Account Created
                      </span>
                      <span className="detail-value">
                        {moment(userData.createdAt).format("DD MMM YYYY, HH:mm")}
                      </span>
                    </div>
                  </div>
                )}

              </div>
              <CurrencyPreferencesCard />
              <PushNotificationsCard />
            </div>

            {/* Security & Password Tab */}
            {activeTab === "security" && (
              <div className="profile-security-tab">
                {/* Verification Status Summary */}
                <div className="security-status-grid">
                  <div className="security-status-item">
                    <span className="security-status-label">Primary Email</span>
                    <Tag color="success" icon={<CheckCircleOutlined />}>
                      Verified
                    </Tag>
                  </div>
                  <div className="security-status-item">
                    <span className="security-status-label">Phone Number</span>
                    <Tag
                      color={userData.isPhoneVerified ? "success" : "warning"}
                      icon={
                        userData.isPhoneVerified ? (
                          <CheckCircleOutlined />
                        ) : (
                          <CloseCircleOutlined />
                        )
                      }
                    >
                      {userData.isPhoneVerified ? "Verified" : "Not Verified"}
                    </Tag>
                  </div>
                  <div className="security-status-item">
                    <span className="security-status-label">Sign-In Method</span>
                    <Tag color={isGoogleUser ? "blue" : "purple"}>
                      {isGoogleUser ? "Google OAuth" : "Email & Password"}
                    </Tag>
                  </div>
                </div>

                {/* Secondary Email Management Card */}
                <div className="security-section-card">
                  <div className="security-section-head">
                    <div>
                      <h3>
                        <MailOutlined /> Secondary Email
                      </h3>
                      <p>Add a backup verified email address for your account.</p>
                    </div>
                    {userData.secondaryEmail ? (
                      <Button
                        danger
                        icon={<DeleteOutlined />}
                        onClick={handleRemoveSecondaryEmailClick}
                        loading={removingSecondaryEmail}
                      >
                        Remove
                      </Button>
                    ) : (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={handleAddSecondaryEmail}
                      >
                        Add Email
                      </Button>
                    )}
                  </div>
                  <div className="security-section-body">
                    {userData.secondaryEmail ? (
                      <div className="secondary-email-display">
                        <strong>{userData.secondaryEmail}</strong>
                        <Tag color={userData.isSecondaryEmailVerified ? "success" : "warning"}>
                          {userData.isSecondaryEmailVerified ? "Verified" : "Not Verified"}
                        </Tag>
                      </div>
                    ) : (
                      <span className="security-muted">No secondary email configured yet.</span>
                    )}
                  </div>
                </div>

                {/* Change Password Inline Card */}
                <div className="security-section-card">
                  <div className="security-section-head">
                    <div>
                      <h3>
                        <LockOutlined /> Change Password
                      </h3>
                      <p>
                        {isGoogleUser
                          ? "Your account uses Google Sign-In."
                          : "Use a strong password with uppercase, lowercase, numbers, and symbols."}
                      </p>
                    </div>
                  </div>
                  <div className="security-section-body">
                    {isGoogleUser ? (
                      <Alert
                        type="info"
                        showIcon
                        message="Password Managed by Google"
                        description="Because you signed in with Google, password changes are handled directly through your Google account security settings."
                        style={{ borderRadius: 10 }}
                      />
                    ) : (
                      <Form
                        form={passwordForm}
                        layout="vertical"
                        onFinish={handleChangePasswordSubmit}
                        autoComplete="off"
                        className="inline-password-form"
                        requiredMark="optional"
                      >
                        <Form.Item
                          label="Current Password"
                          name="oldPassword"
                          rules={[
                            { required: true, message: "Please enter your current password." },
                          ]}
                        >
                          <Input.Password
                            prefix={<LockOutlined />}
                            placeholder="Enter current password"
                            size="large"
                          />
                        </Form.Item>

                        <div className="password-grid-2">
                          <Form.Item
                            label="New Password"
                            name="newPassword"
                            rules={[
                              { required: true, message: "Please enter a new password." },
                              { min: 8, message: "At least 8 characters." },
                            ]}
                          >
                            <Input.Password
                              prefix={<LockOutlined />}
                              placeholder="Create new password"
                              size="large"
                            />
                          </Form.Item>

                          <Form.Item
                            label="Confirm New Password"
                            name="confirmPassword"
                            dependencies={["newPassword"]}
                            rules={[
                              { required: true, message: "Please confirm your new password." },
                              ({ getFieldValue }) => ({
                                validator(_, value) {
                                  if (!value || getFieldValue("newPassword") === value) {
                                    return Promise.resolve();
                                  }
                                  return Promise.reject(new Error("Passwords do not match."));
                                },
                              }),
                            ]}
                          >
                            <Input.Password
                              prefix={<LockOutlined />}
                              placeholder="Re-enter new password"
                              size="large"
                            />
                          </Form.Item>
                        </div>

                        {passwordChangeError && (
                          <Alert
                            message={passwordChangeError}
                            type="error"
                            showIcon
                            style={{ marginBottom: 14, borderRadius: 10 }}
                          />
                        )}

                        <div className="inline-password-actions">
                          <Button
                            onClick={() => {
                              passwordForm.resetFields();
                              setPasswordChangeError(null);
                            }}
                            disabled={changingPassword}
                          >
                            Clear
                          </Button>
                          <Button
                            type="primary"
                            htmlType="submit"
                            loading={changingPassword}
                            icon={<LockOutlined />}
                          >
                            Update Password
                          </Button>
                        </div>
                      </Form>
                    )}
                  </div>
                </div>

                {/* Email Preferences — Product Update Announcements */}
                <div className="security-section-card">
                  <div className="security-section-head" style={{ marginBottom: 0 }}>
                    <div>
                      <h3>
                        <MailOutlined /> Email Preferences
                      </h3>
                      <p>
                        Receive occasional feature announcements and upgrade highlights
                        (max once every 60 days). Critical OTP, password reset, bill reminder,
                        and security emails are always sent.
                      </p>
                    </div>
                    <Switch
                      checked={productUpdatesEnabled}
                      loading={updatingEmailPref}
                      onChange={handleToggleProductUpdates}
                      checkedChildren="Subscribed"
                      unCheckedChildren="Unsubscribed"
                    />
                  </div>
                </div>

                {/* Danger Zone — Account Deletion (7-Day Grace Period) */}
                <div className="security-section-card danger-zone-card">
                  <div className="security-section-head">
                    <div>
                      <h3 style={{ color: "#dc2626" }}>
                        <WarningOutlined /> Danger Zone — Delete Account
                      </h3>
                      <p>
                        Permanently delete your account and associated personal data after a 7-day grace period.
                      </p>
                    </div>
                  </div>
                  <div className="security-section-body">
                    {deletionRequest && deletionRequest.status === "PENDING" ? (
                      <Alert
                        type="warning"
                        showIcon
                        icon={<ExclamationCircleOutlined />}
                        style={{ borderRadius: 10 }}
                        message={
                          <span style={{ fontWeight: 700 }}>
                            Account deletion scheduled for{" "}
                            {moment(deletionRequest.scheduledDeletionAt).format("DD MMM YYYY, hh:mm A")} (
                            {deletionDaysLeft === 0
                              ? "Due today"
                              : `${deletionDaysLeft} day${deletionDaysLeft === 1 ? "" : "s"} remaining`}
                            )
                          </span>
                        }
                        description={
                          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
                            <span>
                              Daily reminder emails are sent at 09:00 AM IST until the deletion date. Your
                              personal transactions, budgets, bills, categories, and goals will be permanently
                              removed. Shared group entries will be anonymized as &ldquo;Deleted User&rdquo;.
                            </span>
                            {deletionRequest.reason && (
                              <span style={{ fontStyle: "italic" }}>
                                Reason: {deletionRequest.reason}
                              </span>
                            )}
                            <div>
                              <Popconfirm
                                title="Cancel account deletion?"
                                description="Your account and all data will remain safe and active."
                                okText="Yes, Keep My Account"
                                onConfirm={handleCancelAccountDeletion}
                              >
                                <Button
                                  type="primary"
                                  icon={<UndoOutlined />}
                                  loading={cancellingDeletion}
                                >
                                  Cancel Deletion Request
                                </Button>
                              </Popconfirm>
                            </div>
                          </div>
                        }
                      />
                    ) : (
                      <div className="danger-zone-content">
                        <p className="security-muted" style={{ margin: 0 }}>
                          When you request deletion, we wait <strong>7 days</strong> before removing your data.
                          You will receive a daily reminder email at 09:00 AM IST and can cancel anytime before
                          Day 7. Solo groups are deleted completely; shared groups keep their history with your
                          name anonymized as &ldquo;Deleted User&rdquo;.
                        </p>
                        <Button
                          danger
                          icon={<DeleteOutlined />}
                          onClick={openDeletionModal}
                        >
                          Request Account Deletion
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Phone OTP Verification Modal */}
      <Modal
        title={
          <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <PhoneOutlined style={{ color: "#2563eb" }} />
            Verify Phone Number
          </span>
        }
        open={phoneOTPModalVisible}
        onCancel={handleCancelPhoneOTP}
        footer={null}
        width={500}
        closable={!verifyingPhoneOTP}
        maskClosable={!verifyingPhoneOTP}
      >
        <div style={{ padding: "20px 0" }}>
          {!phoneOTPSent ? (
            <>
              <p style={{ marginBottom: "16px", fontSize: "15px" }}>
                Enter your phone number to receive OTP:
              </p>
              <PhoneNumberInput
                value={tempPhoneNumber}
                onChange={(val) => setTempPhoneNumber(val)}
                defaultCountryCode={userData.phoneCountryCode || "+91"}
                size="large"
                style={{ marginBottom: "16px" }}
              />
              <OtpChannelSelector
                value={phoneOTPChannel}
                onChange={setPhoneOTPChannel}
                config={otpConfig}
                isIndian={(parsePhoneValue(tempPhoneNumber, userData.phoneCountryCode || "+91").countryCode || "+91") === "+91"}
              />
              {phoneOTPError && (
                <Alert
                  message={phoneOTPError}
                  type="error"
                  showIcon
                  style={{ marginBottom: "16px" }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <Button onClick={handleCancelPhoneOTP}>Cancel</Button>
                <Button
                  type="primary"
                  onClick={handleSendPhoneOTP}
                  loading={sendingPhoneOTP}
                  disabled={!validatePhoneValue(tempPhoneNumber, userData.phoneCountryCode || "+91", { required: true }).isValid || phoneOTPCooldown > 0}
                >
                  {phoneOTPCooldown > 0 ? `Send OTP (${phoneOTPCooldown}s)` : "Send OTP"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p style={{ marginBottom: "16px", fontSize: "15px" }}>
                Enter the 6-digit OTP sent via{" "}
                <strong>{phoneOTPSentChannel === "whatsapp" ? "WhatsApp" : "SMS"}</strong> to{" "}
                <strong>{formatPhoneDisplay(tempPhoneNumber, userData.phoneCountryCode)}</strong>:
              </p>
              {phoneOTPFallbackUsed && (
                <Alert
                  message="WhatsApp was unavailable, so we sent your OTP via SMS."
                  type="info"
                  showIcon
                  style={{ marginBottom: "14px" }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                <OTPInput
                  otp={phoneOTP.split("")}
                  onChange={(otp) => setPhoneOTP(otp)}
                />
              </div>
              {phoneOTPError && (
                <Alert
                  message={phoneOTPError}
                  type="error"
                  showIcon
                  style={{ marginBottom: "16px" }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Button
                  type="link"
                  onClick={handleSendPhoneOTP}
                  loading={sendingPhoneOTP}
                  disabled={sendingPhoneOTP || phoneOTPCooldown > 0}
                >
                  {phoneOTPCooldown > 0
                    ? `Resend OTP in ${phoneOTPCooldown}s`
                    : "Resend OTP"}
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button onClick={handleCancelPhoneOTP}>Cancel</Button>
                  <Button
                    type="primary"
                    onClick={handleVerifyPhoneOTP}
                    loading={verifyingPhoneOTP}
                    disabled={phoneOTP.length !== 6}
                  >
                    Verify
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Remove Secondary Email Confirmation Modal */}
      <Modal
        title={
          <span style={{ display: "flex", alignItems: "center", gap: "8px", color: "#ff4d4f" }}>
            <ExclamationCircleOutlined style={{ color: "#ff4d4f" }} />
            Confirm Removal
          </span>
        }
        open={removeEmailModalVisible}
        onCancel={handleCancelRemoveEmail}
        footer={[
          <Button
            key="cancel"
            onClick={handleCancelRemoveEmail}
          >
            Cancel
          </Button>,
          <Button
            key="remove"
            type="primary"
            danger
            icon={<DeleteOutlined />}
            onClick={handleConfirmRemoveSecondaryEmail}
            loading={removingSecondaryEmail}
          >
            Remove Email
          </Button>,
        ]}
        width={500}
        closable={!removingSecondaryEmail}
        maskClosable={!removingSecondaryEmail}
      >
        <div style={{ padding: "10px 0" }}>
          <p style={{ fontSize: "15px", marginBottom: "0", fontWeight: 500 }}>
            Are you sure you want to remove the secondary email <strong>{userData.secondaryEmail}</strong>? 
            This action cannot be undone.
          </p>
        </div>
      </Modal>

      {/* Secondary Email OTP Verification Modal */}
      <Modal
        title={
          <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <MailOutlined style={{ color: "#2563eb" }} />
            Add Secondary Email
          </span>
        }
        open={secondaryEmailModalVisible}
        onCancel={handleCancelSecondaryEmail}
        footer={null}
        width={500}
        closable={!verifyingSecondaryEmailOTP}
        maskClosable={!verifyingSecondaryEmailOTP}
      >
        <div style={{ padding: "20px 0" }}>
          {!secondaryEmailOTPSent ? (
            <>
              <p style={{ marginBottom: "16px", fontSize: "15px" }}>
                Enter your secondary email address to receive OTP:
              </p>
              <Input
                value={tempSecondaryEmail}
                onChange={(e) => setTempSecondaryEmail(e.target.value)}
                placeholder="Enter secondary email"
                prefix={<MailOutlined style={{ color: "#2563eb" }} />}
                style={{ marginBottom: "16px" }}
                allowClear
                type="email"
              />
              {secondaryEmailOTPError && (
                <Alert
                  message={secondaryEmailOTPError}
                  type="error"
                  showIcon
                  style={{ marginBottom: "16px" }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <Button onClick={handleCancelSecondaryEmail}>Cancel</Button>
                <Button
                  type="primary"
                  onClick={handleSendSecondaryEmailOTP}
                  loading={sendingSecondaryEmailOTP}
                  disabled={!tempSecondaryEmail || !tempSecondaryEmail.includes("@")}
                >
                  Send OTP
                </Button>
              </div>
            </>
          ) : (
            <>
              <p style={{ marginBottom: "16px", fontSize: "15px" }}>
                Enter the 6-digit OTP sent to <strong>{tempSecondaryEmail}</strong>:
              </p>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                <OTPInput
                  otp={secondaryEmailOTP.split("")}
                  onChange={(otp) => setSecondaryEmailOTP(otp)}
                />
              </div>
              {secondaryEmailOTPError && (
                <Alert
                  message={secondaryEmailOTPError}
                  type="error"
                  showIcon
                  style={{ marginBottom: "16px" }}
                />
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Button
                  type="link"
                  onClick={handleSendSecondaryEmailOTP}
                  loading={sendingSecondaryEmailOTP}
                  disabled={sendingSecondaryEmailOTP}
                >
                  Resend OTP
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button onClick={handleCancelSecondaryEmail}>Cancel</Button>
                  <Button
                    type="primary"
                    onClick={handleVerifySecondaryEmailOTP}
                    loading={verifyingSecondaryEmailOTP}
                    disabled={secondaryEmailOTP.length !== 6}
                  >
                    Verify
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Request Account Deletion Modal */}
      <Modal
        title={
          <span style={{ color: "#ef4444" }}>
            <ExclamationCircleOutlined style={{ marginRight: 8 }} />
            Request Account Deletion
          </span>
        }
        open={deletionModalVisible}
        onCancel={() => !submittingDeletion && setDeletionModalVisible(false)}
        footer={[
          <Button
            key="cancel"
            disabled={submittingDeletion}
            onClick={() => setDeletionModalVisible(false)}
          >
            Cancel
          </Button>,
          <Button
            key="confirm"
            type="primary"
            danger
            loading={submittingDeletion}
            disabled={
              isGoogleUser
                ? deletionConfirmText.trim().toUpperCase() !== "DELETE"
                : !deletionPassword
            }
            onClick={handleRequestAccountDeletion}
          >
            Schedule Deletion (7 Days)
          </Button>,
        ]}
        width={520}
        closable={!submittingDeletion}
        maskClosable={!submittingDeletion}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Alert
            type="error"
            showIcon
            message="Permanent Deletion After 7 Days"
            description="Your account, transactions, budgets, bill reminders, categories, and savings goals will be permanently deleted after 7 days. You will receive daily reminder emails at 09:00 AM IST and can cancel anytime before Day 7."
            style={{ borderRadius: 10 }}
          />

          <div>
            <label
              htmlFor="deletion-reason"
              style={{ display: "block", fontWeight: 600, marginBottom: 6 }}
            >
              Reason for leaving (Optional)
            </label>
            <Input.TextArea
              id="deletion-reason"
              rows={2}
              maxLength={400}
              showCount
              placeholder="Help us improve (optional)..."
              value={deletionReason}
              onChange={(e) => setDeletionReason(e.target.value)}
            />
          </div>

          {isGoogleUser ? (
            <div>
              <label
                htmlFor="deletion-confirm-text"
                style={{ display: "block", fontWeight: 600, marginBottom: 6 }}
              >
                Type <code>DELETE</code> to confirm
              </label>
              <Input
                id="deletion-confirm-text"
                placeholder="Type DELETE"
                value={deletionConfirmText}
                onChange={(e) => setDeletionConfirmText(e.target.value)}
                size="large"
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="deletion-password"
                style={{ display: "block", fontWeight: 600, marginBottom: 6 }}
              >
                Enter your current password to confirm
              </label>
              <Input.Password
                id="deletion-password"
                prefix={<LockOutlined />}
                placeholder="Current password"
                value={deletionPassword}
                onChange={(e) => setDeletionPassword(e.target.value)}
                size="large"
              />
            </div>
          )}

          {deletionError && (
            <Alert type="error" showIcon message={deletionError} style={{ borderRadius: 8 }} />
          )}
        </div>
      </Modal>
    </Layout>
  );
};

export default UserProfile;
