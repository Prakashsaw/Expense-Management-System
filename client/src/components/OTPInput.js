import React, { useRef, useEffect } from "react";
import "./OTPInput.css";

/**
 * Shared 6-digit OTP / TOTP Authenticator input used across the entire app.
 * - Uses `inputMode="numeric"` + `pattern="[0-9]*"` so mobile devices keep the
 *   numeric keypad open continuously while moving between boxes (never snaps back to QWERTY).
 * - Full sequential copy/paste & SMS/TOTP autofill support from ANY box (strips non-digits).
 * - Smooth Backspace, ArrowLeft/ArrowRight navigation, and select-on-focus replacement.
 */
const OTPInput = ({ otp, onChange, length = 6, disabled = false, autoFocus = false }) => {
  const inputRefs = useRef([]);

  // Normalize incoming otp prop (supports string or string[]) into fixed-length array
  const chars = Array.from({ length }, (_, i) => {
    const raw = Array.isArray(otp) ? otp[i] : typeof otp === "string" ? otp[i] : "";
    return typeof raw === "string" ? raw.replace(/\D/g, "").slice(0, 1) : "";
  });

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputRefs.current[0]?.focus?.();
    }
  }, [autoFocus, disabled]);

  const emitOtp = (nextChars) => {
    // Keep sequential digits cleanly without inserting misleading placeholder spaces
    onChange(nextChars.join(""));
  };

  const focusBox = (idx) => {
    const safeIdx = Math.max(0, Math.min(length - 1, idx));
    const el = inputRefs.current[safeIdx];
    if (el) {
      el.focus();
      // Ensure caret/selection highlights current digit for effortless overwrite
      requestAnimationFrame(() => {
        try {
          el.setSelectionRange(0, el.value.length);
        } catch {
          // Ignore selection errors on unsupported input types
        }
      });
    }
  };

  const distributeDigits = (rawText, startIndex) => {
    const digits = String(rawText || "").replace(/\D/g, "");
    if (!digits) return;

    const next = [...chars];
    // If user pastes a full code (length >= 6) into ANY box, always fill cleanly from box 0
    const writeFrom = digits.length >= length ? 0 : startIndex;
    let lastFilled = writeFrom;

    for (let i = 0; i < digits.length && writeFrom + i < length; i++) {
      next[writeFrom + i] = digits[i];
      lastFilled = writeFrom + i;
    }

    emitOtp(next);
    // Focus next empty box, or stay on final filled box
    const nextFocus = lastFilled + 1 < length ? lastFilled + 1 : length - 1;
    focusBox(nextFocus);
  };

  const handleChange = (e, index) => {
    if (disabled) return;
    const rawVal = e.target.value || "";
    const digits = rawVal.replace(/\D/g, "");

    // Handles mobile clipboard chip / SMS autofill / multi-char insertion in one event
    if (digits.length > 1) {
      distributeDigits(digits, index);
      return;
    }

    const next = [...chars];
    next[index] = digits;
    emitOtp(next);

    if (digits && index < length - 1) {
      focusBox(index + 1);
    }
  };

  const handlePaste = (e, index) => {
    if (disabled) return;
    e.preventDefault();
    const pasted =
      e.clipboardData?.getData("text/plain") ||
      e.clipboardData?.getData("text") ||
      "";
    distributeDigits(pasted, index);
  };

  const handleKeyDown = (e, index) => {
    if (disabled) return;

    if (e.key === "Backspace") {
      e.preventDefault();
      const next = [...chars];
      if (chars[index]) {
        next[index] = "";
        emitOtp(next);
      } else if (index > 0) {
        next[index - 1] = "";
        emitOtp(next);
        focusBox(index - 1);
      }
      return;
    }

    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
      return;
    }

    if (e.key === "ArrowRight" && index < length - 1) {
      e.preventDefault();
      focusBox(index + 1);
      return;
    }

    // Support direct keyboard digit overwrite when box is already filled
    if (/^\d$/.test(e.key) && chars[index]) {
      e.preventDefault();
      const next = [...chars];
      next[index] = e.key;
      emitOtp(next);
      if (index < length - 1) {
        focusBox(index + 1);
      }
    }
  };

  const handleFocus = (e) => {
    const target = e.target;
    setTimeout(() => {
      try {
        target.select();
      } catch {
        // Ignore on unsupported browsers
      }
    }, 0);
  };

  return (
    <div className="otp-input-container" role="group" aria-label="One-time verification code">
      <div className="otp-input-row">
        {Array.from({ length }).map((_, index) => (
          <input
            key={index}
            ref={(el) => (inputRefs.current[index] = el)}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            enterKeyHint={index === length - 1 ? "done" : "next"}
            aria-label={`Digit ${index + 1} of ${length}`}
            disabled={disabled}
            value={chars[index]}
            onChange={(e) => handleChange(e, index)}
            onPaste={(e) => handlePaste(e, index)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            onFocus={handleFocus}
            className="otp-single-input"
          />
        ))}
      </div>
    </div>
  );
};

export default OTPInput;
