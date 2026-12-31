import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Drawer, Spin, Tooltip, Popconfirm, message } from "antd";
import {
  MessageOutlined,
  SendOutlined,
  SafetyCertificateOutlined,
  DeleteOutlined,
  RobotOutlined,
  HistoryOutlined,
  PlusOutlined,
  ArrowLeftOutlined,
  PushpinOutlined,
  PushpinFilled,
  DownOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import moment from "moment";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as ReTooltip,
  CartesianGrid,
} from "recharts";
import { useApi } from "../../hooks/useApi";
import { useCurrency } from "../../contexts/CurrencyContext";
import { useTheme } from "../../contexts/ThemeContext";
import { formatCurrency, formatCompactCurrency } from "../../utils/formatters";
import "./AskExpenseProDrawer.css";

const QUICK_QUESTIONS = [
  "How much did I spend on food last 3 months?",
  "Compare this month vs last month",
  "Show my 6-month trend",
  "Which budgets are close to limit?",
  "What bills are due soon?",
  "What is my Net Worth?",
  "Show my biggest expenses this month",
  "What is my financial health score?",
];

const GROUP_ORDER = [
  { key: "pinned", label: "Pinned" },
  { key: "today", label: "Today" },
  { key: "last_week", label: "Last Week" },
  { key: "last_month", label: "Last Month" },
  { key: "last_3_months", label: "Last 3 Months" },
  { key: "older", label: "Older" },
];

const classifySessionBucket = (s) => {
  if (s.isPinned) return "pinned";
  const nowIST = moment().utcOffset("+05:30").startOf("day");
  const dIST = moment(s.lastMessageAt).utcOffset("+05:30").startOf("day");
  const diffDays = nowIST.diff(dIST, "days");
  if (diffDays <= 0) return "today";
  if (diffDays <= 6) return "last_week";
  if (diffDays <= 30) return "last_month";
  if (diffDays <= 90) return "last_3_months";
  return "older";
};

const AskExpenseProDrawer = ({ open, onClose }) => {
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [olderSessions, setOlderSessions] = useState([]);
  const [olderCount, setOlderCount] = useState(0);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatQuota, setChatQuota] = useState(null);
  const [mode, setMode] = useState(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 560 : false
  );
  const endRef = useRef(null);
  const { request } = useApi();
  const { preferredCurrency, numberFormat } = useCurrency();
  const { isDark } = useTheme();

  const fmtMoney = useCallback(
    (val) => formatCurrency(val, { currency: preferredCurrency, numberFormat }),
    [preferredCurrency, numberFormat]
  );

  const fmtCompact = useCallback(
    (val) => formatCompactCurrency(val, { currency: preferredCurrency, numberFormat }),
    [preferredCurrency, numberFormat]
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 560);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const loadStatus = useCallback(async () => {
    const res = await request({
      url: "/api/v1/ai/status",
      method: "GET",
      requiresAuth: true,
    });
    if (!res.error && res.data?.status === "success") {
      setChatQuota(res.data.chatQuota || null);
      setMode(res.data.mode || null);
    }
  }, [request]);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    const res = await request({
      url: "/api/v1/ai/chat-sessions",
      method: "GET",
      requiresAuth: true,
    });
    setLoadingSessions(false);
    if (!res.error && Array.isArray(res.data?.sessions)) {
      const list = res.data.sessions;
      setSessions(list);
      setOlderCount(Number(res.data.olderCount) || 0);
      setHasMoreOlder(Boolean(res.data.hasMoreOlder));

      // Default expand: Pinned (if any) + most recent non-empty date group
      setExpandedGroups((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const next = {};
        const hasPinned = list.some((s) => s.isPinned);
        if (hasPinned) next.pinned = true;
        const firstDateKey = ["today", "last_week", "last_month", "last_3_months"].find((k) =>
          list.some((s) => !s.isPinned && classifySessionBucket(s) === k)
        );
        if (firstDateKey) next[firstDateKey] = true;
        return next;
      });
    }
  }, [request]);

  const loadMoreOlderSessions = useCallback(async () => {
    setLoadingOlder(true);
    const res = await request({
      url: `/api/v1/ai/chat-sessions?includeOlder=true&skip=${olderSessions.length}&limit=15`,
      method: "GET",
      requiresAuth: true,
    });
    setLoadingOlder(false);
    if (!res.error && Array.isArray(res.data?.sessions)) {
      setOlderSessions((prev) => {
        const seen = new Set(prev.map((p) => p.sessionId));
        return [...prev, ...res.data.sessions.filter((s) => !seen.has(s.sessionId))];
      });
      setHasMoreOlder(Boolean(res.data.hasMoreOlder));
      setExpandedGroups((prev) => ({ ...prev, older: true }));
    }
  }, [request, olderSessions.length]);

  const toggleGroup = (key) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const togglePinSession = useCallback(
    async (e, s) => {
      e.stopPropagation();
      const nextPinned = !s.isPinned;
      const res = await request({
        url: `/api/v1/ai/chat-sessions/${encodeURIComponent(s.sessionId)}/pin`,
        method: "PATCH",
        data: { isPinned: nextPinned },
        requiresAuth: true,
      });
      if (!res.error && res.data?.session) {
        const updated = res.data.session;
        setSessions((prev) => {
          const exists = prev.some((x) => x.sessionId === updated.sessionId);
          return exists
            ? prev.map((x) => (x.sessionId === updated.sessionId ? updated : x))
            : [updated, ...prev];
        });
        setOlderSessions((prev) => prev.filter((x) => x.sessionId !== updated.sessionId));
        if (nextPinned) {
          setExpandedGroups((prev) => ({ ...prev, pinned: true }));
        }
        message.success(nextPinned ? "Chat pinned" : "Chat unpinned");
      }
    },
    [request]
  );

  const groupedSessions = useMemo(() => {
    const mergedMap = new Map();
    for (const s of [...sessions, ...olderSessions]) {
      mergedMap.set(s.sessionId, s);
    }
    const buckets = {
      pinned: [],
      today: [],
      last_week: [],
      last_month: [],
      last_3_months: [],
      older: [],
    };
    for (const s of mergedMap.values()) {
      const k = classifySessionBucket(s);
      buckets[k].push(s);
    }
    for (const k of Object.keys(buckets)) {
      buckets[k].sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
    }
    return GROUP_ORDER.map((g) => ({ ...g, items: buckets[g.key] })).filter(
      (g) => g.items.length > 0
    );
  }, [sessions, olderSessions]);

  const totalLoadedCount = useMemo(
    () => groupedSessions.reduce((sum, g) => sum + g.items.length, 0),
    [groupedSessions]
  );

  const openSavedSession = useCallback(
    async (sid) => {
      setLoadingSessions(true);
      const res = await request({
        url: `/api/v1/ai/chat-sessions/${encodeURIComponent(sid)}`,
        method: "GET",
        requiresAuth: true,
      });
      setLoadingSessions(false);
      const s = res?.data?.session;
      if (!res.error && s) {
        setSessionId(s.sessionId);
        setMessages(
          (s.messages || []).map((m, idx) => ({
            id: m.msgId || `m-${idx}`,
            role: m.role,
            text: m.role === "user" ? m.text : undefined,
            title: m.title || "ExpensePro AI",
            answer: m.role === "assistant" ? m.text : undefined,
            cards: Array.isArray(m.cards) ? m.cards : [],
            chart: m.chart || null,
            suggestions: Array.isArray(m.suggestions) ? m.suggestions : [],
            context: m.context || null,
            mode: m.mode || "smart_fallback",
          }))
        );
        setShowHistory(false);
      }
    },
    [request]
  );

  const deleteSavedSession = useCallback(
    async (sid) => {
      const res = await request({
        url: `/api/v1/ai/chat-sessions/${encodeURIComponent(sid)}`,
        method: "DELETE",
        requiresAuth: true,
      });
      if (!res.error) {
        setSessions((prev) => prev.filter((s) => s.sessionId !== sid));
        setOlderSessions((prev) => prev.filter((s) => s.sessionId !== sid));
        if (sessionId === sid) {
          setSessionId(null);
          setMessages([]);
        }
        message.success("Conversation deleted");
      }
    },
    [request, sessionId]
  );

  const startNewChat = useCallback(() => {
    setSessionId(null);
    setMessages([]);
    setShowHistory(false);
  }, []);

  useEffect(() => {
    if (open) {
      loadStatus();
      loadSessions();
    }
  }, [open, loadStatus, loadSessions]);

  useEffect(() => {
    if (endRef.current && typeof endRef.current.scrollIntoView === "function") {
      endRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending]);

  const sendQuestion = useCallback(
    async (rawText) => {
      const question = String(rawText ?? input).trim();
      if (question.length < 2 || sending) return;

      setInput("");
      setShowHistory(false);
      const historyPayload = messages
        .filter((m) => !m.error)
        .slice(-6)
        .map((m) => ({
          role: m.role,
          text: m.role === "user" ? m.text : m.answer || "",
          context: m.context || null,
        }));

      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: "user", text: question },
      ]);
      setSending(true);

      const res = await request({
        url: "/api/v1/ai/ask",
        method: "POST",
        data: {
          question,
          sessionId: sessionId || undefined,
          history: historyPayload,
          displayCurrency: preferredCurrency,
          numberFormat,
        },
        requiresAuth: true,
      });

      setSending(false);

      if (res.error) {
        const errMsg =
          typeof res.error === "string"
            ? res.error
            : res.error?.response?.data?.message ||
              res.error?.message ||
              "Could not answer right now. Please try again.";
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: "assistant", error: errMsg },
        ]);
        return;
      }

      if (res.data?.sessionId) setSessionId(res.data.sessionId);
      if (res.data?.chatQuota) setChatQuota(res.data.chatQuota);
      if (res.data?.mode) setMode(res.data.mode);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          title: res.data?.title || "ExpensePro AI",
          answer: res.data?.answer || "No summary available.",
          cards: Array.isArray(res.data?.cards) ? res.data.cards : [],
          chart: res.data?.chart || null,
          suggestions: Array.isArray(res.data?.suggestions) ? res.data.suggestions : [],
          context: res.data?.context || null,
          mode: res.data?.skipQuota ? "instant" : res.data?.mode || "smart_fallback",
        },
      ]);
      loadSessions();
    },
    [input, sending, messages, sessionId, request, preferredCurrency, numberFormat, loadSessions]
  );

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendQuestion();
    }
  };

  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "rgba(148,163,184,0.14)" : "rgba(148,163,184,0.28)";
  const tooltipStyle = {
    background: isDark ? "#0f172a" : "#ffffff",
    border: isDark ? "1px solid #334155" : "1px solid #cbd5e1",
    borderRadius: 10,
    fontSize: 12,
    color: isDark ? "#f8fafc" : "#0f172a",
  };

  return (
    <Drawer
      className="ask-drawer"
      placement="right"
      width={isMobile ? "100%" : 440}
      open={open}
      onClose={onClose}
      closable={false}
      destroyOnClose={false}
      title={
        <div className="ask-header-stack">
          <div className="ask-header-top">
            <div className="ask-header-brand">
              <span className="ask-header-avatar">
                <RobotOutlined />
              </span>
              <span className="ask-header-name">Ask ExpensePro</span>
            </div>

            <div className="ask-header-actions">
              <Tooltip title={showHistory ? "Back to chat" : "Saved chat history"} trigger="hover">
                <button
                  type="button"
                  className={`ask-clear-btn ${showHistory ? "active" : ""}`}
                  onClick={() => {
                    const next = !showHistory;
                    setShowHistory(next);
                    if (next) loadSessions();
                  }}
                  aria-label="Toggle chat history"
                >
                  {showHistory ? <ArrowLeftOutlined /> : <HistoryOutlined />}
                  <span className="ask-btn-text">{showHistory ? "Chat" : "History"}</span>
                  {!showHistory && totalLoadedCount > 0 && (
                    <span className="ask-count-badge">{totalLoadedCount}</span>
                  )}
                </button>
              </Tooltip>
              {(messages.length > 0 || showHistory) && (
                <Tooltip title="Start new conversation" trigger="hover">
                  <button
                    type="button"
                    className="ask-clear-btn"
                    onClick={startNewChat}
                    aria-label="Start new chat"
                  >
                    <PlusOutlined />
                    <span className="ask-btn-text">New</span>
                  </button>
                </Tooltip>
              )}
              <Tooltip title="Close assistant" trigger="hover">
                <button
                  type="button"
                  className="ask-close-btn"
                  onClick={onClose}
                  aria-label="Close Ask ExpensePro"
                >
                  <CloseOutlined />
                </button>
              </Tooltip>
            </div>
          </div>

          <div className="ask-header-meta">
            <span className="ask-pill readonly">
              <SafetyCertificateOutlined /> Read-Only
            </span>
            {chatQuota && mode !== "smart_fallback" && (
              <span className="ask-pill quota">
                {chatQuota.remaining}/{chatQuota.limit} free chat queries left
              </span>
            )}
          </div>
        </div>
      }
    >
      {showHistory ? (
        <div className="ask-messages">
          <div className="ask-history-head">
            <h4>Conversation History</h4>
            <span>Tap any thread to continue with full context</span>
          </div>
          {loadingSessions ? (
            <div style={{ textAlign: "center", padding: 28 }}>
              <Spin />
            </div>
          ) : groupedSessions.length === 0 ? (
            <div className="ask-welcome" style={{ textAlign: "center" }}>
              <h4>No saved chats yet</h4>
              <p style={{ marginBottom: 0 }}>
                Your conversations are saved automatically (pinned chats never expire!) so you can continue anytime across devices.
              </p>
            </div>
          ) : (
            <div className="ask-history-groups">
              {groupedSessions.map((group) => {
                const isExpanded = Boolean(expandedGroups[group.key]);
                return (
                  <div key={group.key} className="ask-history-group">
                    <button
                      type="button"
                      className={`ask-group-header ${group.key === "pinned" ? "is-pinned" : ""}`}
                      onClick={() => toggleGroup(group.key)}
                      aria-expanded={isExpanded}
                    >
                      <span className="ask-group-title">
                        {group.key === "pinned" && <PushpinFilled className="ask-group-pin-icon" />}
                        <span>{group.label}</span>
                        <span className="ask-group-count">{group.items.length}</span>
                      </span>
                      <DownOutlined
                        className={`ask-group-chevron ${isExpanded ? "open" : ""}`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="ask-history-list">
                        {group.items.map((s) => (
                          <div
                            key={s.sessionId}
                            role="button"
                            tabIndex={0}
                            className={`ask-history-item ${sessionId === s.sessionId ? "active" : ""} ${s.isPinned ? "pinned" : ""}`}
                            onClick={() => openSavedSession(s.sessionId)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openSavedSession(s.sessionId);
                              }
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="ask-history-title">{s.title}</div>
                              {s.preview && <div className="ask-history-preview">{s.preview}</div>}
                              <div className="ask-history-meta">
                                {s.messageCount} msgs • {moment(s.lastMessageAt).fromNow()}
                              </div>
                            </div>
                            <div
                              className="ask-history-item-actions"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Tooltip title={s.isPinned ? "Unpin chat" : "Pin chat"} trigger="hover">
                                <button
                                  type="button"
                                  className={`ask-history-pin ${s.isPinned ? "pinned" : ""}`}
                                  onClick={(e) => {
                                    e.currentTarget.blur();
                                    togglePinSession(e, s);
                                  }}
                                  aria-label={s.isPinned ? "Unpin conversation" : "Pin conversation"}
                                >
                                  {s.isPinned ? <PushpinFilled /> : <PushpinOutlined />}
                                </button>
                              </Tooltip>
                              <Popconfirm
                                title="Delete this conversation?"
                                okText="Delete"
                                cancelText="Cancel"
                                okButtonProps={{ danger: true }}
                                placement="topRight"
                                onConfirm={() => deleteSavedSession(s.sessionId)}
                              >
                                <button
                                  type="button"
                                  className="ask-history-del"
                                  aria-label="Delete conversation"
                                  onClick={(e) => e.currentTarget.blur()}
                                >
                                  <DeleteOutlined />
                                </button>
                              </Popconfirm>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {hasMoreOlder && (
                <button
                  type="button"
                  className="ask-load-older-btn"
                  disabled={loadingOlder}
                  onClick={loadMoreOlderSessions}
                >
                  {loadingOlder ? <Spin size="small" /> : null}
                  {loadingOlder
                    ? "Loading older chats..."
                    : `Load older chats${olderCount > olderSessions.length ? ` (${olderCount - olderSessions.length})` : ""}`}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
      <div className="ask-messages">
        {messages.length === 0 ? (
          <div className="ask-welcome">
            <h4>Ask anything about your money</h4>
            <p>
              Powered by <strong>ExpensePro AI</strong> using read-only summaries —
              exact math comes straight from your ledger, and your data is never modified.
            </p>
            <div className="ask-suggestions">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="ask-chip"
                  onClick={() => sendQuestion(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`ask-msg ${msg.role}`}>
              <div className="ask-bubble">
                {msg.role === "user" ? (
                  msg.text
                ) : msg.error ? (
                  <span className="ask-error">{msg.error}</span>
                ) : (
                  <>
                    <div className="ask-bubble-title">
                      <span>{msg.title}</span>
                      <span className="ask-bubble-source">
                        {msg.mode === "ai"
                          ? "ExpensePro AI"
                          : msg.mode === "instant"
                            ? "Instant Reply"
                            : "Instant Engine"}
                      </span>
                    </div>
                    <div>{msg.answer}</div>

                    {msg.cards?.length > 0 && (
                      <div className={`ask-kpi-grid ${msg.cards.length === 4 ? "count-4" : ""}`}>
                        {msg.cards.map((c, idx) => (
                          <div key={idx} className="ask-kpi-card">
                            <div className="ask-kpi-label" title={c.label}>
                              {c.label}
                            </div>
                            <div className={`ask-kpi-value ${c.tone || ""}`}>
                              {c.format === "currency" && Number.isFinite(Number(c.value))
                                ? fmtMoney(c.value)
                                : c.value ?? "—"}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.chart?.data?.length > 0 && (
                      <div className="ask-chart-wrap">
                        <ResponsiveContainer width="100%" height={180}>
                          <BarChart
                            data={msg.chart.data}
                            margin={{ top: 6, right: 8, left: -10, bottom: 2 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                            <XAxis
                              dataKey="name"
                              tick={{ fill: axisColor, fontSize: 10 }}
                              axisLine={{ stroke: gridColor }}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: axisColor, fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) =>
                                msg.chart.valueFormat === "score"
                                  ? String(v)
                                  : fmtCompact(v)
                              }
                            />
                            <ReTooltip
                              contentStyle={tooltipStyle}
                              labelStyle={{ color: isDark ? "#e2e8f0" : "#0f172a", fontWeight: 700 }}
                              itemStyle={{ color: isDark ? "#f8fafc" : "#0f172a" }}
                              cursor={{
                                fill: isDark ? "rgba(148,163,184,0.12)" : "rgba(37,99,235,0.08)",
                              }}
                              formatter={(value) =>
                                msg.chart.valueFormat === "score"
                                  ? `${value} pts`
                                  : fmtMoney(value)
                              }
                            />
                            {(msg.chart.series || []).map((s) => (
                              <Bar
                                key={s.key}
                                dataKey={s.key}
                                name={s.label}
                                fill={s.color || "#2563eb"}
                                radius={[5, 5, 0, 0]}
                                maxBarSize={36}
                              />
                            ))}
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    {Array.isArray(msg.suggestions) && msg.suggestions.length > 0 && (
                      <div className="ask-followups">
                        <span className="ask-followups-label">Suggested next:</span>
                        <div className="ask-followups-list">
                          {msg.suggestions.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="ask-followup-chip"
                              disabled={sending}
                              onClick={() => sendQuestion(s)}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="ask-msg assistant">
            <div className="ask-bubble" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Spin size="small" />
              <span style={{ fontSize: "0.8rem", opacity: 0.8 }}>
                Checking your ledger summaries…
              </span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      )}

      <div className="ask-composer">
        <div className="ask-composer-row">
          <textarea
            className="ask-composer-input"
            rows={1}
            maxLength={300}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask or say Hi... (e.g. today's spend)"
            aria-label="Ask ExpensePro a question"
          />
          <button
            type="button"
            className="ask-send-btn"
            disabled={sending || input.trim().length < 2}
            onClick={() => sendQuestion()}
            aria-label="Send question"
          >
            <SendOutlined />
          </button>
        </div>
        <div className="ask-foot-note">
          Read-only assistant • Zero PII sent • Never modifies transactions
        </div>
      </div>
    </Drawer>
  );
};

export const AskExpenseProFab = ({ onClick }) => (
  <Tooltip title="Ask ExpensePro AI (Read-Only)" placement="left" trigger="hover">
    <button
      type="button"
      className="ask-fab"
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      aria-label="Ask ExpensePro AI"
    >
      <span className="ask-fab-icon">
        <MessageOutlined />
      </span>
      <span className="ask-fab-label">Ask AI</span>
    </button>
  </Tooltip>
);

export default AskExpenseProDrawer;
