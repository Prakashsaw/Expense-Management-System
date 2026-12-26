import { LoadingOutlined, PhoneFilled } from "@ant-design/icons";
import { Alert, Button, Form, Input, message } from "antd";
import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../OTPEmailVerification/OTPVerificationForm.css";
import { BASE_URL } from "../../utils/baseURL";
import axios from "axios";
import { getResponseError } from "../../utils/getResponseError";
import OTPInput from "../../components/OTPInput";
import PhoneNumberInput from "../../components/common/PhoneNumberInput";
import Header1 from "../../components/Layout/Header1";
import Footer from "../../components/Layout/Footer";

// OTP Input Wrapper to integrate with Ant Design Form
const OTPInputWrapper = ({ value, onChange }) => {
  const otpArray = typeof value === 'string' ? value.split('') : (value || []);
  
  const handleChange = (newOtp) => {
    const otpString = typeof newOtp === 'string' ? newOtp : newOtp.join('');
    if (onChange) {
      onChange(otpString);
    }
  };
  
  return (
    <OTPInput
      otp={otpArray}
      onChange={handleChange}
    />
  );
};

const SendOTPAndVerifyPhone = () => {
  const [loading, setLoading] = useState(false);
  const [sendingOTPError, setSendingOTPError] = useState(null);
  const [response, setResponse] = useState([]);
  const [lastPhone, setLastPhone] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [verifyForm] = Form.useForm();
  const navigate = useNavigate();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const submitHandlerForSendOTP = async (values) => {
    try {
      setLoading(true);
      const res = await axios.post(
        `${BASE_URL}/api/v1/users/send-phone-otp`,
        values
      );
      setResponse(res.data);
      setLastPhone(res.data?.phoneNumber || values.phoneNumber);
      setCooldown(res.data?.cooldownSeconds || 60);
      setLoading(false);
      setSendingOTPError(null);
      message.success("OTP sent successfully to your phone number!");
    } catch (error) {
      const retryAfter = error.response?.data?.retryAfterSeconds;
      if (retryAfter && Number(retryAfter) > 0) {
        setCooldown(Number(retryAfter));
      }
      setLoading(false);
      const errMsg = getResponseError(error);
      setSendingOTPError(errMsg);
      message.error(errMsg || "Failed to send OTP.");
    }
  };

  const submitHandlerForVerifyOTP = async (values) => {
    try {
      setLoading(true);
      await axios.post(`${BASE_URL}/api/v1/users/verify-phone-otp`, values);
      setLoading(false);
      setResponse([]);
      setSendingOTPError(null);
      message.success("OTP verified successfully...!");
      setResponse(false);
      navigate("/otp-verified-success");
    } catch (error) {
      setLoading(false);
      setResponse([]);
      setSendingOTPError(getResponseError(error));
      message.error("Something went wrong in verifying OTP...!");
      console.log(error);
    }
  };

  const handleResendOTP = () => {
    if (cooldown > 0 || !lastPhone) return;
    submitHandlerForSendOTP({ phoneNumber: lastPhone });
  };

  return (
    <>
      <Header1 />
      <div className="auth-page-wrapper">
        <div className="otp-content">
          <div className="otp-verification-page">
            <div className="otp-verification-form">
            {response && response.success ? (
              <Form
                form={verifyForm}
                layout="vertical"
                initialValues={{
                  remember: true,
                  phoneNumber: response.phoneNumber,
                }}
                onFinish={submitHandlerForVerifyOTP}
                autoComplete="off"
              >
                <h2 className="header-name">Verify OTP</h2>
                <p className="otp-description">Please enter OTP which you have received on your phone.</p>

                <Form.Item
                  label="Phone Number"
                  name="phoneNumber"
                  rules={[
                    {
                      required: true,
                      message: "Please enter your phone number...!",
                    },
                  ]}
                >
                  <Input
                    prefix={<PhoneFilled />}
                    className="form-input"
                    type="number"
                    placeholder="Phone Number"
                    disabled={true}
                    size="large"
                  />
                </Form.Item>

                {/* <Form.Item
                  label="OTP"
                  name="otp"
                  rules={[
                    {
                      required: true,
                      message: "Please enter your OTP...!",
                    },
                  ]}
                >
                  <Input
                    prefix={<LockOutlined />}
                    className="pass-input"
                    type="number"
                    placeholder="OTP"
                    style={{
                      height: 40,
                    }}
                  />
                </Form.Item> */}

                <Form.Item
                  label="OTP"
                  name="otp"
                  rules={[
                    {
                      required: true,
                      message: "Please enter your OTP...!",
                    },
                    {
                      len: 6,
                      message: "OTP must be 6 digits!",
                    },
                  ]}
                >
                  <OTPInputWrapper />
                </Form.Item>
                {sendingOTPError && (
                  <Alert
                    message={sendingOTPError}
                    type="error"
                    showIcon
                    style={{ marginBottom: 15 }}
                  />
                )}

                <div className="loading-text pb-2 mt-2 d-flex justify-content-center">
                  <button className="btn" disabled={loading}>
                    {loading ? <LoadingOutlined /> : "Submit OTP"}
                  </button>
                </div>
                <div className="text pt-2 d-flex justify-content-center">
                  <Button
                    type="link"
                    onClick={handleResendOTP}
                    disabled={loading || cooldown > 0}
                  >
                    {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                  </Button>
                </div>
              </Form>
            ) : (
              <Form
                layout="vertical"
                initialValues={{
                  remember: true,
                }}
                onFinish={submitHandlerForSendOTP}
                autoComplete="off"
              >
                <h2 className="header-name">Send OTP</h2>
                <p className="otp-description">
                  Please enter your phone number. You will receive an OTP to
                  verify your phone.
                </p>

                <Form.Item
                  label="Phone Number"
                  name="phoneNumber"
                  rules={[
                    {
                      required: true,
                      message: "Please enter your phone number.",
                    },
                  ]}
                >
                  <PhoneNumberInput
                    placeholder="Enter mobile number"
                    defaultCountryCode="+91"
                    size="large"
                  />
                </Form.Item>

                {sendingOTPError && (
                  <Alert
                    message={sendingOTPError}
                    type="error"
                    showIcon
                    style={{ marginBottom: 15 }}
                  />
                )}

                <div className="loading-text pb-2 mt-2 d-flex justify-content-center">
                  <button className="btn" disabled={loading || cooldown > 0}>
                    {loading ? (
                      <LoadingOutlined />
                    ) : cooldown > 0 ? (
                      `Send OTP (${cooldown}s)`
                    ) : (
                      "Send OTP"
                    )}
                  </button>
                </div>
                <div className="text pt-2 d-flex justify-content-center">
                  <Link to="/login">Login here!</Link>
                </div>
              </Form>
            )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default SendOTPAndVerifyPhone;
