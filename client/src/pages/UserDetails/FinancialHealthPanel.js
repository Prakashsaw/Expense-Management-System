import React from "react";
import { useNavigate } from "react-router-dom";
import { Button, Empty, Progress, Tag } from "antd";
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  TrophyOutlined,
} from "@ant-design/icons";
import { useCurrency } from "../../contexts/CurrencyContext";
import { formatCurrency } from "../../utils/formatters";
import "./FinancialHealthPanel.css";

const RADIUS = 72;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const FinancialHealthPanel = ({ data }) => {
  const navigate = useNavigate();
  useCurrency();

  if (!data) {
    return (
      <div className="fhs-panel">
        <Empty description="Health score is unavailable right now. Click Re-Scan Now to retry." />
      </div>
    );
  }

  const score = Math.max(0, Math.min(100, Number(data.totalScore) || 0));
  const dashOffset = CIRCUMFERENCE * (1 - score / 100);
  const strokeColor = data.gradeColor || "#2563eb";
  const metrics = data.metrics || {};
  const pillars = data.pillars || [];
  const tips = data.tips || [];

  return (
    <div className="fhs-wrap">
      {/* Hero Score Gauge Card */}
      <div className="fhs-hero-card">
        <div className="fhs-gauge-box" aria-label={`Financial Health Score ${score} out of 100`}>
          <svg className="fhs-gauge-svg" width="172" height="172" viewBox="0 0 172 172">
            <circle
              className="fhs-gauge-track"
              cx="86"
              cy="86"
              r={RADIUS}
              strokeWidth="14"
            />
            <circle
              className="fhs-gauge-progress"
              cx="86"
              cy="86"
              r={RADIUS}
              strokeWidth="14"
              stroke={strokeColor}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="fhs-gauge-center">
            <span className="fhs-score-num">{score}</span>
            <span className="fhs-score-of">out of 100</span>
          </div>
        </div>

        <div className="fhs-hero-copy">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "inherit" }}>
            <Tag
              color={
                score >= 70
                  ? "success"
                  : score >= 55
                  ? "processing"
                  : score >= 40
                  ? "warning"
                  : "error"
              }
              icon={<TrophyOutlined />}
              style={{ margin: 0, fontWeight: 700, fontSize: 13, padding: "2px 10px" }}
            >
              Grade {data.grade} &bull; {data.gradeLabel}
            </Tag>
          </div>
          <h3>Your Financial Health Score</h3>
          <p>
            Scored deterministically across 5 pillars: 90-day Savings Rate, Liquid Emergency
            Runway, Budget Adherence, Bill On-Time Streak, and Credit Utilization — 100% private.
          </p>

          <div className="fhs-quick-metrics">
            <div className="fhs-qm-box">
              <span>90d Income</span>
              <strong>{formatCurrency(metrics.income90 || 0)}</strong>
            </div>
            <div className="fhs-qm-box">
              <span>90d Expense</span>
              <strong>{formatCurrency(metrics.expense90 || 0)}</strong>
            </div>
            <div className="fhs-qm-box">
              <span>Liquid Buffer</span>
              <strong>{formatCurrency(metrics.liquidReserve || 0)}</strong>
            </div>
            <div className="fhs-qm-box">
              <span>Runway</span>
              <strong>
                {metrics.runwayMonths !== null && metrics.runwayMonths !== undefined
                  ? `${metrics.runwayMonths} mo`
                  : "N/A"}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Pillars Breakdown */}
      <div className="fhs-panel">
        <h3>Score Breakdown (5 Pillars)</h3>
        <div className="fhs-pillars-grid">
          {pillars.map((p) => {
            const pct = p.maxScore > 0 ? Math.round((p.score / p.maxScore) * 100) : 0;
            return (
              <div key={p.key} className="fhs-pillar-card">
                <div className="fhs-pillar-top">
                  <strong>{p.label}</strong>
                  <span className="fhs-pillar-pts" style={{ color: p.color }}>
                    {p.score} / {p.maxScore}
                  </span>
                </div>
                <Progress
                  percent={pct}
                  strokeColor={p.color}
                  size="small"
                  format={() => p.metric}
                />
                <span className="fhs-pillar-note">{p.note}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Actionable Tips */}
      <div className="fhs-panel">
        <h3>How to Boost Your Score</h3>
        {tips.length === 0 ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#10b981", fontWeight: 600 }}>
            <CheckCircleOutlined style={{ fontSize: 18 }} />
            Every pillar looks healthy — keep up your financial discipline!
          </div>
        ) : (
          <div className="fhs-tips-list">
            {tips.map((t) => (
              <div key={t.id} className={`fhs-tip-row ${t.priority}`}>
                <div className="fhs-tip-copy">
                  <strong>{t.title}</strong>
                  <span>{t.desc}</span>
                </div>
                {t.actionPath && (
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    onClick={() => navigate(t.actionPath)}
                  >
                    {t.actionLabel || "Open"} <ArrowRightOutlined />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default FinancialHealthPanel;
