import React, { useState, useEffect } from "react";
import { CloseOutlined, DownloadOutlined, ShareAltOutlined } from "@ant-design/icons";
import "./PwaInstallBanner.css";

const DISMISS_KEY = "expensepro_pwa_dismissed_at";
const DISMISS_DAYS = 7;

const isStandaloneMode = () => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
};

const isIosSafari = () => {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  return isIos && isSafari;
};

const wasRecentlyDismissed = () => {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const elapsedMs = Date.now() - Number(raw);
    return Number.isFinite(elapsedMs) && elapsedMs < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
};

/**
 * Subtle, dismissable "Install ExpensePro" prompt for Android/Chrome/Edge
 * (via beforeinstallprompt) and iOS Safari (Add to Home Screen tip).
 * Automatically hides once installed in standalone mode or for 7 days after dismissal.
 */
const PwaInstallBanner = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isStandaloneMode() || wasRecentlyDismissed()) return undefined;

    const handleBeforeInstall = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
      setVisible(true);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
      setVisible(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Show gentle iOS Safari install tip on mobile after brief delay
    let iosTimer = null;
    if (isIosSafari()) {
      iosTimer = setTimeout(() => {
        setShowIosTip(true);
        setVisible(true);
      }, 3500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      if (iosTimer) clearTimeout(iosTimer);
    };
  }, []);

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage failures
    }
    setVisible(false);
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    try {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === "accepted") {
        setVisible(false);
      }
    } finally {
      setDeferredPrompt(null);
    }
  };

  if (!visible || (!deferredPrompt && !showIosTip)) return null;

  return (
    <div className="pwa-install-banner" role="dialog" aria-label="Install ExpensePro app">
      <img
        src="/logo192.png"
        alt="ExpensePro"
        className="pwa-install-icon"
      />
      <div className="pwa-install-copy">
        <strong>Install ExpensePro</strong>
        {deferredPrompt ? (
          <span>Add to your home screen for faster, app-like access.</span>
        ) : (
          <span>
            Tap <ShareAltOutlined /> <strong>Share</strong> then{" "}
            <strong>Add to Home Screen</strong>.
          </span>
        )}
      </div>
      <div className="pwa-install-actions">
        {deferredPrompt && (
          <button
            type="button"
            className="pwa-install-btn"
            onClick={handleInstall}
          >
            <DownloadOutlined /> Install
          </button>
        )}
        <button
          type="button"
          className="pwa-dismiss-btn"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
        >
          <CloseOutlined />
        </button>
      </div>
    </div>
  );
};

export default PwaInstallBanner;
