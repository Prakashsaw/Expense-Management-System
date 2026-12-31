const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;

const toUtcDayStart = (d) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  dt.setUTCHours(0, 0, 0, 0);
  return dt;
};

const toUtcDayEnd = (d) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  dt.setUTCHours(23, 59, 59, 999);
  return dt;
};

const RECURRING_MONTHLY_FACTOR = {
  Daily: 30,
  Weekly: 4.333,
  Biweekly: 2.167,
  "Bi-weekly": 2.167,
  Monthly: 1,
  Quarterly: 1 / 3,
  Yearly: 1 / 12,
};

const computeMedian = (arr = []) => {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
};

/**
 * Pure, deterministic Budget Burn-Rate Forecasting, 30/90-Day Cashflow Projection,
 * and Z-Score Spending Spike / Outlier Anomaly Detection Engine.
 * Zero external API calls — strictly excludes internal "Transfer" entries.
 */
const runForecastAndAnomalyScan = ({
  transactions = [],
  budgets = [],
  recurringRules = [],
  bills = [],
  now = new Date(),
}) => {
  const todayStart = toUtcDayStart(now);
  const todayEnd = toUtcDayEnd(now);

  // Strict filter: exclude internal transfers
  const ledger = transactions.filter(
    (t) => (t.type === "Income" || t.type === "Expense") && Number(t.amount) > 0 && t.date
  );
  const expenses = ledger.filter((t) => t.type === "Expense");

  // =========================================================================
  // 1. BUDGET BURN-RATE FORECASTING
  // =========================================================================
  const budgetForecasts = [];
  for (const b of budgets) {
    if (b.isActive === false) continue;
    const budgetAmount = Number(b.amount) || 0;
    if (budgetAmount <= 0) continue;

    const bStart = toUtcDayStart(b.startDate);
    const bEnd = toUtcDayEnd(b.endDate);
    if (!bStart || !bEnd || todayEnd < bStart || todayStart > bEnd) continue;

    const totalDays = Math.max(1, Math.round((toUtcDayStart(bEnd) - bStart) / DAY_MS) + 1);
    const elapsedDays = Math.max(
      1,
      Math.min(totalDays, Math.round((todayStart - bStart) / DAY_MS) + 1)
    );
    const remainingDays = Math.max(0, totalDays - elapsedDays);

    const spent = round2(
      expenses
        .filter((tx) => {
          if (String(tx.category || "").trim() !== String(b.category || "").trim()) return false;
          const d = new Date(tx.date);
          return d >= bStart && d <= bEnd;
        })
        .reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0)
    );

    const remaining = round2(budgetAmount - spent);
    const pctUsed = round2((spent / budgetAmount) * 100);
    const dailyBurnRate = round2(spent / elapsedDays);
    const safeDailyAllowance =
      remainingDays > 0 ? round2(Math.max(0, remaining) / remainingDays) : 0;
    const projectedSpend = round2(spent + dailyBurnRate * remainingDays);
    const projectedPct = round2((projectedSpend / budgetAmount) * 100);
    const projectedOverrun = round2(Math.max(0, projectedSpend - budgetAmount));
    const threshold = Number(b.alertThreshold ?? 80);

    let daysUntilExceeded = null;
    if (spent >= budgetAmount) {
      daysUntilExceeded = 0;
    } else if (dailyBurnRate > 0) {
      daysUntilExceeded = Math.ceil((budgetAmount - spent) / dailyBurnRate);
    }

    let status = "on_track";
    if (spent >= budgetAmount) {
      status = "exceeded";
    } else if (projectedSpend > budgetAmount && daysUntilExceeded !== null && daysUntilExceeded <= remainingDays) {
      status = "at_risk";
    } else if (projectedPct >= threshold) {
      status = "watch";
    }

    budgetForecasts.push({
      budgetId: b.budgetId,
      category: b.category,
      period: b.period,
      budgetAmount,
      spent,
      remaining,
      pctUsed,
      elapsedDays,
      remainingDays,
      totalDays,
      dailyBurnRate,
      safeDailyAllowance,
      projectedSpend,
      projectedPct,
      projectedOverrun,
      daysUntilExceeded,
      alertThreshold: threshold,
      status,
    });
  }

  // Sort most urgent first
  const statusRank = { exceeded: 0, at_risk: 1, watch: 2, on_track: 3 };
  budgetForecasts.sort(
    (a, b) =>
      (statusRank[a.status] ?? 4) - (statusRank[b.status] ?? 4) ||
      b.projectedPct - a.projectedPct
  );

  // =========================================================================
  // 2. 30-DAY & 90-DAY PROJECTED CASHFLOW (Weighted Moving Avg + Recurring + Bills)
  // =========================================================================
  const d30Ago = new Date(todayStart.getTime() - 29 * DAY_MS);
  const d90Ago = new Date(todayStart.getTime() - 89 * DAY_MS);

  const sumWindow = (type, from, to) =>
    ledger
      .filter((tx) => {
        if (tx.type !== type) return false;
        const d = new Date(tx.date);
        return d >= from && d <= to;
      })
      .reduce((s, tx) => s + (Number(tx.amount) || 0), 0);

  const inc30 = sumWindow("Income", d30Ago, todayEnd);
  const incPrev60 = sumWindow("Income", d90Ago, new Date(d30Ago.getTime() - 1));
  const exp30 = sumWindow("Expense", d30Ago, todayEnd);
  const expPrev60 = sumWindow("Expense", d90Ago, new Date(d30Ago.getTime() - 1));

  // Weighted monthly rate: 60% recent 30d, 40% prior 60d avg (falls back cleanly when history < 30d)
  const monthlyAvgIncome = round2(
    incPrev60 > 0 ? inc30 * 0.6 + (incPrev60 / 2) * 0.4 : inc30
  );
  const monthlyAvgExpense = round2(
    expPrev60 > 0 ? exp30 * 0.6 + (expPrev60 / 2) * 0.4 : exp30
  );

  // Active recurring monthly totals (used as floor if higher than trailing avg)
  let recMonthlyIncome = 0;
  let recMonthlyExpense = 0;
  for (const r of recurringRules) {
    if (r.isPaused || r.completed) continue;
    const factor = RECURRING_MONTHLY_FACTOR[r.frequency] ?? 1;
    const amt = (Number(r.amount) || 0) * factor;
    if (r.type === "Income") recMonthlyIncome += amt;
    else if (r.type === "Expense") recMonthlyExpense += amt;
  }
  recMonthlyIncome = round2(recMonthlyIncome);
  recMonthlyExpense = round2(recMonthlyExpense);

  // Upcoming unpaid bills within 30d and 90d
  const d30Ahead = new Date(todayEnd.getTime() + 30 * DAY_MS);
  const d90Ahead = new Date(todayEnd.getTime() + 90 * DAY_MS);
  const activeBills = bills.filter((b) => !b.isPaid && b.isActive !== false && b.dueDate);

  const bills30 = round2(
    activeBills
      .filter((b) => {
        const d = new Date(b.dueDate);
        return d >= todayStart && d <= d30Ahead;
      })
      .reduce((s, b) => s + (Number(b.amount) || 0), 0)
  );
  const bills90 = round2(
    activeBills
      .filter((b) => {
        const d = new Date(b.dueDate);
        return d >= todayStart && d <= d90Ahead;
      })
      .reduce((s, b) => s + (Number(b.amount) || 0), 0)
  );

  const projMonthlyIncome = round2(Math.max(monthlyAvgIncome, recMonthlyIncome));
  const projMonthlyExpense = round2(Math.max(monthlyAvgExpense, recMonthlyExpense));

  const horizon30 = {
    days: 30,
    projectedIncome: projMonthlyIncome,
    projectedExpense: round2(projMonthlyExpense + bills30),
    baseExpense: projMonthlyExpense,
    scheduledBills: bills30,
    projectedNet: round2(projMonthlyIncome - (projMonthlyExpense + bills30)),
  };

  const horizon90 = {
    days: 90,
    projectedIncome: round2(projMonthlyIncome * 3),
    projectedExpense: round2(projMonthlyExpense * 3 + bills90),
    baseExpense: round2(projMonthlyExpense * 3),
    scheduledBills: bills90,
    projectedNet: round2(projMonthlyIncome * 3 - (projMonthlyExpense * 3 + bills90)),
  };

  // Monthly projection chart series (Month +1, +2, +3)
  const monthlySeries = [1, 2, 3].map((mIdx) => {
    const winStart = new Date(todayStart.getTime() + (mIdx - 1) * 30 * DAY_MS);
    const winEnd = new Date(todayEnd.getTime() + mIdx * 30 * DAY_MS);
    const winBills = round2(
      activeBills
        .filter((b) => {
          const d = new Date(b.dueDate);
          return d >= winStart && d <= winEnd;
        })
        .reduce((s, b) => s + (Number(b.amount) || 0), 0)
    );
    const monthLabelDate = new Date(todayStart.getTime() + mIdx * 30 * DAY_MS);
    const label = monthLabelDate.toLocaleString("en-US", { month: "short", year: "2-digit" });
    return {
      label: `Next ${mIdx * 30}d (${label})`,
      Income: projMonthlyIncome,
      Expense: round2(projMonthlyExpense + winBills),
      Net: round2(projMonthlyIncome - (projMonthlyExpense + winBills)),
    };
  });

  // =========================================================================
  // 3. SPENDING SPIKE & Z-SCORE ANOMALY DETECTION
  // =========================================================================
  const anomalies = [];
  const categories = [...new Set(expenses.map((t) => String(t.category || "").trim()).filter(Boolean))];

  for (const cat of categories) {
    const catExpenses = expenses.filter((t) => String(t.category || "").trim() === cat);

    // 4 consecutive 30-day buckets: [0]=current 30d, [1..3]=prior 3 baseline windows
    const buckets = [0, 0, 0, 0];
    for (const tx of catExpenses) {
      const daysAgo = Math.floor((todayEnd - new Date(tx.date)) / DAY_MS);
      if (daysAgo >= 0 && daysAgo < 30) buckets[0] += Number(tx.amount) || 0;
      else if (daysAgo >= 30 && daysAgo < 60) buckets[1] += Number(tx.amount) || 0;
      else if (daysAgo >= 60 && daysAgo < 90) buckets[2] += Number(tx.amount) || 0;
      else if (daysAgo >= 90 && daysAgo < 120) buckets[3] += Number(tx.amount) || 0;
    }

    const current30 = round2(buckets[0]);
    const baseline = buckets.slice(1).filter((v) => v > 0);

    if (baseline.length >= 1 && current30 > 0) {
      const mean = baseline.reduce((s, v) => s + v, 0) / baseline.length;
      const variance =
        baseline.reduce((s, v) => s + (v - mean) ** 2, 0) / baseline.length;
      const stdDev = Math.sqrt(variance);
      const diff = round2(current30 - mean);
      const multiplier = mean > 0 ? round2(current30 / mean) : 0;
      const zScore = stdDev > 0 ? round2((current30 - mean) / stdDev) : 0;

      // Require meaningful baseline (>= ₹200) & delta (>= ₹300) to eliminate noise
      if (
        mean >= 200 &&
        diff >= 300 &&
        multiplier >= 1.4 &&
        (zScore >= 1.5 || multiplier >= 1.8)
      ) {
        anomalies.push({
          id: `spike:${cat}`,
          kind: "category_spike",
          category: cat,
          severity: multiplier >= 2.2 || zScore >= 2.5 ? "high" : "medium",
          currentAmount: current30,
          baselineAverage: round2(mean),
          difference: diff,
          multiplier,
          zScore,
          baselineMonths: baseline.length,
        });
      }
    }

    // Single-transaction outlier in last 30 days vs historical median
    const recentCatTxs = catExpenses.filter(
      (tx) => Math.floor((todayEnd - new Date(tx.date)) / DAY_MS) >= 0 &&
              Math.floor((todayEnd - new Date(tx.date)) / DAY_MS) < 30
    );
    const histCatTxs = catExpenses.filter(
      (tx) => Math.floor((todayEnd - new Date(tx.date)) / DAY_MS) >= 30
    );

    if (histCatTxs.length >= 3 && recentCatTxs.length > 0) {
      const medianAmt = computeMedian(histCatTxs.map((t) => Number(t.amount) || 0));
      if (medianAmt >= 200) {
        for (const tx of recentCatTxs) {
          const amt = Number(tx.amount) || 0;
          if (amt >= 1000 && amt >= medianAmt * 2.5) {
            const mult = round2(amt / medianAmt);
            anomalies.push({
              id: `outlier:${tx.transactionId}`,
              kind: "single_outlier",
              transactionId: tx.transactionId,
              category: cat,
              refrence: tx.refrence || cat,
              date: tx.date,
              severity: mult >= 4 ? "high" : "medium",
              currentAmount: round2(amt),
              baselineAverage: round2(medianAmt),
              difference: round2(amt - medianAmt),
              multiplier: mult,
              zScore: null,
              baselineMonths: histCatTxs.length,
            });
          }
        }
      }
    }
  }

  anomalies.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "high" ? -1 : 1;
    return b.multiplier - a.multiplier;
  });

  const atRiskBudgetCount = budgetForecasts.filter(
    (b) => b.status === "at_risk" || b.status === "exceeded"
  ).length;

  return {
    budgetForecasts,
    cashflowForecast: {
      horizon30,
      horizon90,
      monthlySeries,
      recurringMonthlyIncome: recMonthlyIncome,
      recurringMonthlyExpense: recMonthlyExpense,
      trailingAvgIncome: monthlyAvgIncome,
      trailingAvgExpense: monthlyAvgExpense,
    },
    anomalies: anomalies.slice(0, 12),
    summary: {
      activeBudgetsChecked: budgetForecasts.length,
      atRiskBudgetCount,
      anomalyCount: anomalies.length,
      highSeverityCount: anomalies.filter((a) => a.severity === "high").length,
      projectedNet30: horizon30.projectedNet,
      projectedNet90: horizon90.projectedNet,
    },
  };
};

module.exports = {
  runForecastAndAnomalyScan,
  round2,
};
