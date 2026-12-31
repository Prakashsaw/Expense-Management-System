import React, { useState, useEffect, useRef, useCallback } from "react";
import { Input, Button, Tooltip, message } from "antd";
import {
  AudioOutlined,
  AudioMutedOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  InfoCircleOutlined,
  SoundOutlined,
  PauseCircleOutlined,
} from "@ant-design/icons";
import moment from "moment";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import "./AiSmartEntryBar.css";

const SAMPLE_PROMPTS = [
  "Paid 320 for Blinkit groceries yesterday",
  "Received 50000 salary today",
  "1200 electricity bill",
];

const MODE_LABELS = {
  ai: "ExpensePro AI",
  smart_fallback: "Smart Parser",
};

const CURRENCY_SPOKEN = {
  INR: "rupees",
  USD: "dollars",
  EUR: "euros",
  GBP: "pounds",
  AED: "dirhams",
  SGD: "Singapore dollars",
  CAD: "Canadian dollars",
  AUD: "Australian dollars",
  JPY: "yen",
  CHF: "Swiss francs",
};

const CURRENCY_SYMBOLS = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "AED ",
  SGD: "S$",
  CAD: "C$",
  AUD: "A$",
  JPY: "¥",
  CHF: "CHF ",
};

const TTS_PREF_KEY = "aiSmartEntryVoiceReadback";

const getSpeechRecognitionCtor = () => {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

const isTtsSupported = () =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance !== "undefined";

const PREFERRED_VOICE_PATTERNS = [
  /neerja/i,
  /google.*english.*india/i,
  /microsoft.*online.*natural.*en-in/i,
  /heera/i,
  /aditi|raveena|veena|kavya/i,
  /google uk english female/i,
  /google us english/i,
  /microsoft.*(jenny|aria|ava|sonia|libby).*natural/i,
  /samantha|karen|moira|tessa/i,
  /zira/i,
];

const AVOID_VOICE_PATTERNS = [/\bravi\b/i, /\bmark\b/i, /\bdavid\b/i, /\bgeorge\b/i, /espeak/i];

const pickBestVoice = (voices = []) => {
  if (!voices.length) return null;

  const englishVoices = voices.filter((v) => /^en([-_]|$)/i.test(v.lang || ""));
  const pool = englishVoices.length ? englishVoices : voices;

  let best = pool[0];
  let bestScore = -999;

  for (const voice of pool) {
    const name = `${voice.name || ""} ${voice.voiceURI || ""}`;
    let score = 0;

    // Prioritize natural/neural/cloud-rendered browser voices (much clearer than legacy SAPI5)
    if (/natural|neural|online/i.test(name)) score += 40;
    if (/google/i.test(name)) score += 32;

    // Prefer Indian English when available, then clean UK/US English
    if (/en[-_]in/i.test(voice.lang || "")) score += 18;
    else if (/en[-_](gb|us)/i.test(voice.lang || "")) score += 12;

    // Explicit clear female voice preference
    if (/female|woman|girl/i.test(name)) score += 25;
    PREFERRED_VOICE_PATTERNS.forEach((pattern, idx) => {
      if (pattern.test(name)) score += 50 - idx * 3;
    });

    // Deprioritize legacy robotic male voices
    if (AVOID_VOICE_PATTERNS.some((p) => p.test(name))) score -= 60;

    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best;
};

const buildSpokenConfirmation = (draft) => {
  if (!draft) return "";
  const currWord = CURRENCY_SPOKEN[draft.currency] || draft.currency || "";
  const amountPart =
    draft.amount != null ? `${draft.amount} ${currWord}`.trim() : "";
  const typeWord = String(draft.type || "Expense").toLowerCase();
  const shortCat = String(draft.category || "")
    .replace(/^(expense|income)\s+in\s+/i, "")
    .trim();
  const refPart =
    draft.reference && draft.reference.toLowerCase() !== shortCat.toLowerCase()
      ? `, for ${draft.reference}`
      : "";
  const datePart = draft.date
    ? `, on ${moment(draft.date, "YYYY-MM-DD").format("MMMM D")}`
    : "";

  if (!amountPart) {
    return `Auto-filled ${typeWord}${shortCat ? `, in ${shortCat}` : ""}${datePart}. Please enter the amount, review, and tap Add Transaction.`;
  }

  return `Done! Filled ${amountPart}, ${typeWord}${shortCat ? ` in ${shortCat}` : ""}${refPart}${datePart}. Please review, and click Add Transaction to save.`;
};

const buildVisualSummary = (draft) => {
  if (!draft) return "";
  const sym = CURRENCY_SYMBOLS[draft.currency] || `${draft.currency || ""} `;
  const shortCat = String(draft.category || "")
    .replace(/^(expense|income)\s+in\s+/i, "")
    .trim();
  const parts = [
    draft.amount != null ? `${sym}${draft.amount}` : "Amount needed",
    draft.type || "Expense",
    shortCat || draft.category,
    draft.date ? moment(draft.date, "YYYY-MM-DD").format("DD MMM YYYY") : "",
    draft.reference || "",
  ].filter(Boolean);
  return parts.join(" • ");
};

const AiSmartEntryBar = ({
  categories = [],
  onApplyDraft,
  autoFocus = false,
  isOpen = true,
}) => {
  const [text, setText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceReadback, setVoiceReadback] = useState(() => {
    try {
      return localStorage.getItem(TTS_PREF_KEY) !== "false";
    } catch {
      return true;
    }
  });
  const [quota, setQuota] = useState(null);
  const [aiMode, setAiMode] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const cachedVoicesRef = useRef([]);
  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = isTtsSupported();

  // Preload browser speech voices asynchronously (Chrome populates them on `voiceschanged`)
  useEffect(() => {
    if (!isTtsSupported()) return undefined;
    const syncVoices = () => {
      try {
        cachedVoicesRef.current = window.speechSynthesis.getVoices() || [];
      } catch {
        cachedVoicesRef.current = [];
      }
    };
    syncVoices();
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", syncVoices);
      return () =>
        window.speechSynthesis.removeEventListener("voiceschanged", syncVoices);
    }
    return undefined;
  }, []);

  const stopSpeaking = useCallback(() => {
    if (isTtsSupported()) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speakText = useCallback(
    (sentence) => {
      if (!isTtsSupported() || !sentence) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new window.SpeechSynthesisUtterance(sentence);

        const available =
          cachedVoicesRef.current.length > 0
            ? cachedVoicesRef.current
            : window.speechSynthesis.getVoices?.() || [];
        const bestVoice = pickBestVoice(available);

        if (bestVoice) {
          utter.voice = bestVoice;
          utter.lang = bestVoice.lang || "en-IN";
        } else {
          utter.lang = "en-IN";
        }

        // Slightly gentler pace & pitch for crisp, pleasant intelligibility
        utter.rate = 0.94;
        utter.pitch = 1.04;
        utter.volume = 1;

        utter.onstart = () => setSpeaking(true);
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);

        window.speechSynthesis.speak(utter);
      } catch {
        setSpeaking(false);
      }
    },
    []
  );

  // Stop mic & speech cleanly when modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      recognitionRef.current?.stop?.();
      stopSpeaking();
      setListening(false);
    }
  }, [isOpen, stopSpeaking]);

  useEffect(() => {
    if (autoFocus && isOpen) {
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [autoFocus, isOpen]);

  useEffect(() => {
    let mounted = true;
    const loadStatus = async () => {
      try {
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        if (!user?.token) return;
        const { data } = await axios.get(`${BASE_URL}/api/v1/ai/status`, {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        if (!mounted) return;
        setAiMode(data.mode || "ai");
        setQuota(data.quota);
      } catch {
        // Silent — bar still works cleanly with server validation
      }
    };
    loadStatus();
    return () => {
      mounted = false;
      recognitionRef.current?.stop?.();
      if (isTtsSupported()) window.speechSynthesis.cancel();
    };
  }, []);

  const toggleVoiceReadback = () => {
    setVoiceReadback((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(TTS_PREF_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      if (!next) stopSpeaking();
      message.info(next ? "Voice confirmation enabled" : "Voice confirmation muted");
      return next;
    });
  };

  const handleParse = useCallback(
    async (overrideText = null, { fromVoice = false } = {}) => {
      const input = String(overrideText ?? text).trim();
      if (input.length < 3) {
        setErrorMsg('Type or speak a short note like "320 Blinkit groceries yesterday".');
        return;
      }

      try {
        setParsing(true);
        setErrorMsg("");
        setLastResult(null);
        stopSpeaking();

        const user = JSON.parse(localStorage.getItem("user") || "{}");
        const { data } = await axios.post(
          `${BASE_URL}/api/v1/ai/smart-entry`,
          {
            text: input,
            categories: categories.map((c) => ({ name: c.name, type: c.type || "Both" })),
          },
          { headers: { Authorization: `Bearer ${user.token}` } }
        );

        setAiMode(data.mode || (data.usedFallback ? "smart_fallback" : "ai"));
        setQuota(data.quota);
        setLastResult(data);
        onApplyDraft?.(data.draft, data);
        message.success("Form auto-filled! Please review before saving.");

        // Option A: Always speak back when used hands-free via Mic, or when Voice toggle is ON
        if (ttsSupported && (fromVoice || voiceReadback)) {
          speakText(buildSpokenConfirmation(data.draft));
        }
      } catch (err) {
        const msg = getResponseError(err, "Could not parse smart entry.");
        setErrorMsg(msg);
        message.warning(msg);
        if (ttsSupported && fromVoice) {
          speakText("Sorry, I could not auto-fill that entry. Please check and try again.");
        }
      } finally {
        setParsing(false);
      }
    },
    [text, categories, onApplyDraft, speakText, stopSpeaking, ttsSupported, voiceReadback]
  );

  const handleToggleVoice = () => {
    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      message.info("Voice input is best supported in Chrome, Edge, or Safari.");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }

    stopSpeaking();

    try {
      const rec = new SpeechCtor();
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setListening(true);
        setErrorMsg("");
      };
      rec.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          setText(transcript);
          message.info(`Heard: "${transcript}" — auto-filling...`);
          // Option A: true 1-tap hands-free flow (fills input -> parses -> speaks confirmation!)
          handleParse(transcript, { fromVoice: true });
        }
      };
      rec.onerror = (event) => {
        if (event?.error === "not-allowed") {
          setErrorMsg("Microphone permission denied. Please allow mic access in your browser.");
        } else {
          setErrorMsg("Could not capture speech. Try speaking closer or typing your entry.");
        }
      };
      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg("Could not start voice input on this browser.");
    }
  };

  const handleReplayOrStop = () => {
    if (speaking) {
      stopSpeaking();
      return;
    }
    if (lastResult?.draft) {
      speakText(buildSpokenConfirmation(lastResult.draft));
    }
  };

  return (
    <div className="ai-se-box">
      <div className="ai-se-header">
        <div className="ai-se-header-top">
          <span className="ai-se-title">
            <ThunderboltOutlined /> AI Smart Entry (Text or Voice)
          </span>
          {ttsSupported && (
            <Tooltip
              title={
                voiceReadback
                  ? "Voice confirmation ON (click to mute typed entries)"
                  : "Voice confirmation muted (mic entries still speak)"
              }
            >
              <button
                type="button"
                className={`ai-se-tts-btn ${voiceReadback ? "active" : ""}`}
                onClick={toggleVoiceReadback}
                aria-label={voiceReadback ? "Mute voice confirmation" : "Enable voice confirmation"}
              >
                <SoundOutlined />
                <span>{voiceReadback ? "Voice ON" : "Muted"}</span>
              </button>
            </Tooltip>
          )}
        </div>
        <div className="ai-se-header-meta">
          <span className="ai-se-badge">
            {MODE_LABELS[aiMode] || "ExpensePro AI"} •{" "}
            {quota ? `${quota.remaining}/${quota.limit} left` : "Checking quota…"}
          </span>
        </div>
      </div>

      <div className="ai-se-row">
        <Input.TextArea
          ref={inputRef}
          className="ai-se-input"
          value={text}
          autoSize={{ minRows: 1, maxRows: 5 }}
          onChange={(e) => setText(e.target.value)}
          onPressEnter={(e) => {
            if (!e.shiftKey) {
              e.preventDefault();
              handleParse();
            }
          }}
          maxLength={280}
          placeholder='e.g. "320 Blinkit groceries yesterday"'
        />
        <div className="ai-se-controls">
          <Tooltip
            title={
              !speechSupported
                ? "Voice input not supported in this browser"
                : listening
                ? "Stop listening"
                : "1-tap voice: speak → auto-fill → confirm aloud"
            }
          >
            <button
              type="button"
              className={`ai-se-mic-btn ${listening ? "listening" : ""}`}
              onClick={handleToggleVoice}
              aria-label={listening ? "Stop voice input" : "Start voice input"}
            >
              {listening ? <AudioMutedOutlined /> : <AudioOutlined />}
            </button>
          </Tooltip>
          <Button
            type="primary"
            size="large"
            className="ai-se-parse-btn"
            icon={<ThunderboltOutlined />}
            loading={parsing}
            onClick={() => handleParse()}
          >
            Auto-Fill
          </Button>
        </div>
      </div>

      <div className="ai-se-chips">
        {SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample}
            type="button"
            className="ai-se-chip"
            onClick={() => {
              setText(sample);
              handleParse(sample);
            }}
          >
            {sample}
          </button>
        ))}
      </div>

      {lastResult && (
        <div className={`ai-se-feedback ${lastResult.usedFallback ? "warn" : ""}`}>
          <div style={{ width: "100%" }}>
            <div>
              <CheckCircleOutlined style={{ marginRight: 6 }} />
              Auto-filled via <strong>{MODE_LABELS[lastResult.mode] || "ExpensePro AI"}</strong>
              {lastResult.fallbackReason === "RATE_LIMITED"
                ? " (busy right now — offline parser used)"
                : ""}
              . Review below &amp; click <strong>Add Transaction</strong>.
            </div>
            <div className="ai-se-summary-row">
              <span>{buildVisualSummary(lastResult.draft)}</span>
              {ttsSupported && (
                <button
                  type="button"
                  className="ai-se-replay-btn"
                  onClick={handleReplayOrStop}
                >
                  {speaking ? <PauseCircleOutlined /> : <SoundOutlined />}
                  <span>{speaking ? "Stop" : "Replay"}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="ai-se-feedback warn">
          <span>
            <InfoCircleOutlined style={{ marginRight: 6 }} />
            {errorMsg}
          </span>
        </div>
      )}
    </div>
  );
};

export default AiSmartEntryBar;
