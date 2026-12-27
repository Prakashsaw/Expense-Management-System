import React from "react";

/**
 * Minimalist outlined user-in-circle profile icon matching modern fintech headers.
 */
const ProfileCircleIcon = ({ size = 19, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`profile-circle-icon ${className}`.trim()}
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <circle cx="12" cy="12" r="9.5" />
    <circle cx="12" cy="9.5" r="3" />
    <path d="M6.4 18.6a6.5 6.5 0 0 1 11.2 0" />
  </svg>
);

export default ProfileCircleIcon;
