import React, { useState, useEffect } from "react";
import Layout from "./Layout";
import Header1 from "./Header1";
import Footer from "./Footer";

const hasValidUserSession = () => {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && typeof parsed === "object");
  } catch {
    return false;
  }
};

/**
 * Renders the authenticated Sidebar shell when signed in,
 * or the public Header1/Footer shell when signed out.
 * Keeps public pages (Contact, Terms, Privacy) accessible without exposing secure features.
 */
const PublicOrAuthLayout = ({ children, className = "" }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(hasValidUserSession);

  useEffect(() => {
    const syncAuth = () => setIsLoggedIn(hasValidUserSession());
    syncAuth();
    window.addEventListener("storage", syncAuth);
    return () => window.removeEventListener("storage", syncAuth);
  }, []);

  if (isLoggedIn) {
    return <Layout className={className}>{children}</Layout>;
  }

  return (
    <>
      <Header1 />
      {children}
      <Footer />
    </>
  );
};

export default PublicOrAuthLayout;
