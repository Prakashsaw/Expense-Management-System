const { computeAccountBalances } = require("./accountBalanceUtils");

const DAY_MS = 24 * 60 * 60 * 1000;
const round1 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 10) / 10;
const round2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;

const getGradeMeta = (score) => {
  if (score >= 85) return { grade: "A+", label: "Excellent", color: "#10b981" };
  if (score >= 70) return { grade: "A", label: "Strong", color: "#059669" };
  if (score >= 55) return { grade: "B", label: "Good", color: "#2563eb" };
  if (score >= 40) return { grade: "C", label: "Fair", color: "#f59e0b" };
  return { grade: "D", label: "Needs Focus", color: "#ef4444" };
};

/**
 * Pure deterministic Financial Health Score (0–100) computed from 5 pillars.
 * Zero external APIs — strictly excludes internal "Transfer" entries.
 */
const computeFinancialHealthScore = ({
  transactions = [],
  budgets = [],
  bills = [],
  goals = [],
  accounts = [],
  now = new Date(),
}) => {
  const nowTs = new Date(now).getTime();
  const d90Ago = new Date(nowTs - 90 * DAY_MS);
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);

  // Strict non-transfer ledger for cashflow metrics
  const ledger = transactions.filter(
    (t) => (t.type === "Income" || t.type === "Expense") && Number(t.amount) > 0 && t.date
  );
  const recent90 = ledger.filter((t) => new Date(t.date) >= d90Ago);

  const income90 = recent90
    .filter((t) => t.type === "Income")
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const expense90 = recent90
    .filter((t) => t.type === "Expense")
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const avgMonthlyExpense = expense90 > 0 ? expense90 / 3 : 0;

  const tips = [];

  // -------------------------------------------------------------------------
  // Pillar 1: Savings Rate (25 pts)
  // -------------------------------------------------------------------------
  const savingsRatePct =
    income90 > 0 ? round1(((income90 - expense90) / income90) * 100) : null;
  let savingsScore = 12;
  let savingsNote = "Log income entries to unlock a personalized savings score.";
  if (savingsRatePct !== null) {
    if (savingsRatePct >= 30) {
      savingsScore = 25;
      savingsNote = `Outstanding ${savingsRatePct}% savings rate over the last 90 days.`;
    } else if (savingsRatePct >= 20) {
      savingsScore = 20;
      savingsNote = `Strong ${savingsRatePct}% savings rate (aim for 30%+ to max this pillar).`;
    } else if (savingsRatePct >= 10) {
      savingsScore = 14;
      savingsNote = `${savingsRatePct}% saved — trimming non-essential spend can push you above 20%.`;
      tips.push({
        id: "tip-savings",
        priority: "medium",
        title: "Raise your savings rate above 20%",
        desc: `You saved ${savingsRatePct}% over the last 90 days. Automating a monthly SIP or recurring savings goal helps lock in surplus cash early.`,
        actionLabel: "Open Savings Goals",
        actionPath: "/user/goals",
      });
    } else if (savingsRatePct > 0) {
      savingsScore = 8;
      savingsNote = `Only ${savingsRatePct}% saved recently — review top expense categories.`;
      tips.push({
        id: "tip-savings",
        priority: "high",
        title: "Low savings margin detected",
        desc: `Your 90-day savings rate is ${savingsRatePct}%. Check Smart Audit for repeating subscriptions or category spikes.`,
        actionLabel: "Open Budgets",
        actionPath: "/user/budgets",
      });
    } else {
      savingsScore = 2;
      savingsNote = `Spending exceeded income (${savingsRatePct}% savings rate).`;
      tips.push({
        id: "tip-savings",
        priority: "high",
        title: "Expenses exceeded income over 90 days",
        desc: `Tighten variable spending and pause non-essential subscriptions to restore positive cashflow.`,
        actionLabel: "Review Analytics",
        actionPath: "/user/analytics",
      });
    }
  }

  // -------------------------------------------------------------------------
  // Pillar 2: Emergency Fund Runway (20 pts)
  // -------------------------------------------------------------------------
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  let liquidReserve = 0;
  let creditUtilization = null;
  let totalCreditLimit = 0;
  let totalCreditUsed = 0;

  if (activeAccounts.length > 0) {
    const { accounts: enriched, netWorthSummary } = computeAccountBalances(
      activeAccounts,
      transactions
    );
    liquidReserve = round2(
      enriched
        .filter((a) => ["bank", "cash", "wallet"].includes(a.type))
        .reduce((s, a) => s + Math.max(Number(a.currentBalance) || 0, 0), 0)
    );
    totalCreditLimit = netWorthSummary.totalCreditLimit || 0;
    totalCreditUsed = netWorthSummary.totalCreditUsed || 0;
    creditUtilization = totalCreditLimit > 0 ? netWorthSummary.creditUtilization : null;
  }

  // Fallback to total saved across Savings Goals if no liquid accounts configured
  if (liquidReserve <= 0 && goals.length > 0) {
    liquidReserve = round2(
      goals.reduce((s, g) => s + Math.max(Number(g.currentAmount) || 0, 0), 0)
    );
  }

  const runwayMonths =
    avgMonthlyExpense > 0 ? round1(liquidReserve / avgMonthlyExpense) : null;
  let emergencyScore = 10;
  let emergencyNote = "Add Bank/Cash accounts or Savings Goals to measure your runway.";
  if (runwayMonths !== null) {
    if (runwayMonths >= 6) {
      emergencyScore = 20;
      emergencyNote = `Solid ${runwayMonths} months of liquid expense coverage.`;
    } else if (runwayMonths >= 3) {
      emergencyScore = 15;
      emergencyNote = `${runwayMonths} months covered — aim for 6 months for full protection.`;
    } else if (runwayMonths >= 1) {
      emergencyScore = 9;
      emergencyNote = `${runwayMonths} months of runway — build toward 3–6 months.`;
      tips.push({
        id: "tip-emergency",
        priority: "medium",
        title: "Strengthen your emergency fund to 3–6 months",
        desc: `Your current liquid reserve covers about ${runwayMonths} months of expenses.`,
        actionLabel: "Add Funds to Goal",
        actionPath: "/user/goals",
      });
    } else {
      emergencyScore = 4;
      emergencyNote = `Under 1 month (${runwayMonths} mo) of liquid buffer tracked.`;
      tips.push({
        id: "tip-emergency",
        priority: "high",
        title: "Build a starter emergency buffer",
        desc: "Link your Bank/Cash accounts in Accounts & Net Worth or create an Emergency Fund goal.",
        actionLabel: "Open Accounts",
        actionPath: "/user/accounts",
      });
    }
  } else if (activeAccounts.length === 0 && goals.length === 0) {
    tips.push({
      id: "tip-emergency-setup",
      priority: "low",
      title: "Track your Bank & Cash balances",
      desc: "Add your primary Bank Account or Emergency Goal to unlock accurate runway scoring.",
      actionLabel: "Open Accounts",
      actionPath: "/user/accounts",
    });
  }

  // -------------------------------------------------------------------------
  // Pillar 3: Budget Adherence (20 pts)
  // -------------------------------------------------------------------------
  const activeBudgets = budgets.filter((b) => {
    if (b.isActive === false || (Number(b.amount) || 0) <= 0) return false;
    const s = new Date(b.startDate);
    const e = new Date(b.endDate);
    e.setUTCHours(23, 59, 59, 999);
    return todayStart >= s && todayStart <= e;
  });

  let budgetScore = 10;
  let budgetNote = "No active budgets covering today — create one for full points.";
  if (activeBudgets.length > 0) {
    let withinLimit = 0;
    let withinThreshold = 0;
    for (const b of activeBudgets) {
      const s = new Date(b.startDate);
      const e = new Date(b.endDate);
      e.setUTCHours(23, 59, 59, 999);
      const spent = ledger
        .filter((t) => t.type === "Expense" && t.category === b.category && new Date(t.date) >= s && new Date(t.date) <= e)
        .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
      const pct = (spent / Number(b.amount)) * 100;
      if (pct <= 100) withinLimit += 1;
      if (pct <= (Number(b.alertThreshold) || 80)) withinThreshold += 1;
    }
    const ratio = (withinLimit * 0.7 + withinThreshold * 0.3) / activeBudgets.length;
    budgetScore = Math.round(ratio * 20);
    const overCount = activeBudgets.length - withinLimit;
    budgetNote =
      overCount === 0
        ? `All ${activeBudgets.length} active budget${activeBudgets.length > 1 ? "s are" : " is"} within limit.`
        : `${overCount} of ${activeBudgets.length} active budget${activeBudgets.length > 1 ? "s" : ""} exceeded limit.`;
    if (overCount > 0) {
      tips.push({
        id: "tip-budget",
        priority: "high",
        title: `${overCount} budget${overCount > 1 ? "s" : ""} over limit`,
        desc: "Adjust discretionary spending or rebalance category budgets to stay on plan.",
        actionLabel: "Manage Budgets",
        actionPath: "/user/budgets",
      });
    }
  } else {
    tips.push({
      id: "tip-budget-setup",
      priority: "low",
      title: "Set up at least one monthly budget",
      desc: "Budgets unlock real-time 80% push alerts and up to 20 points on your Health Score.",
      actionLabel: "Create Budget",
      actionPath: "/user/budgets",
    });
  }

  // -------------------------------------------------------------------------
  // Pillar 4: Bill On-Time Streak (15 pts)
  // -------------------------------------------------------------------------
  const activeBills = bills.filter((b) => b.isActive !== false);
  const overdueBills = activeBills.filter(
    (b) => !b.isPaid && b.dueDate && new Date(b.dueDate) < todayStart
  );
  let billScore = 15;
  let billNote = "Zero overdue bills — great payment discipline!";
  if (overdueBills.length > 0) {
    billScore = Math.max(2, 15 - overdueBills.length * 5);
    billNote = `${overdueBills.length} overdue bill${overdueBills.length > 1 ? "s need" : " needs"} attention.`;
    tips.push({
      id: "tip-bills",
      priority: "high",
      title: `Clear ${overdueBills.length} overdue bill${overdueBills.length > 1 ? "s" : ""}`,
      desc: "Paying bills on time avoids late fees and protects your credit score.",
      actionLabel: "Open Bill Reminders",
      actionPath: "/user/bills",
    });
  } else if (activeBills.length === 0) {
    billScore = 12;
    billNote = "No bills tracked yet — add reminders to never miss due dates.";
  }

  // -------------------------------------------------------------------------
  // Pillar 5: Credit Utilization & Debt Health (20 pts)
  // -------------------------------------------------------------------------
  let creditScore = 14;
  let creditNote = "No credit card limit added yet (neutral baseline).";
  if (creditUtilization !== null) {
    if (creditUtilization < 10) {
      creditScore = 20;
      creditNote = `Excellent ${creditUtilization.toFixed(1)}% credit utilization.`;
    } else if (creditUtilization < 30) {
      creditScore = 17;
      creditNote = `Healthy ${creditUtilization.toFixed(1)}% utilization (ideal < 30%).`;
    } else if (creditUtilization < 50) {
      creditScore = 12;
      creditNote = `${creditUtilization.toFixed(1)}% utilization — try bringing it under 30%.`;
      tips.push({
        id: "tip-credit",
        priority: "medium",
        title: "Keep credit utilization below 30%",
        desc: `You're currently using ${creditUtilization.toFixed(1)}% of your tracked credit limit.`,
        actionLabel: "View Credit Cards",
        actionPath: "/user/accounts",
      });
    } else if (creditUtilization < 70) {
      creditScore = 7;
      creditNote = `Elevated ${creditUtilization.toFixed(1)}% credit utilization.`;
      tips.push({
        id: "tip-credit",
        priority: "high",
        title: "High credit card utilization",
        desc: `At ${creditUtilization.toFixed(1)}%, paying down balances before your statement day can quickly improve credit health.`,
        actionLabel: "Pay Card via Transfer",
        actionPath: "/user/accounts",
      });
    } else {
      creditScore = 3;
      creditNote = `Very high ${creditUtilization.toFixed(1)}% credit utilization.`;
      tips.push({
        id: "tip-credit",
        priority: "high",
        title: "Critical credit card utilization",
        desc: `Using ${creditUtilization.toFixed(1)}% of your limit increases interest cost and hurts credit scores.`,
        actionLabel: "View Credit Cards",
        actionPath: "/user/accounts",
      });
    }
  }

  const totalScore = Math.max(
    0,
    Math.min(100, Math.round(savingsScore + emergencyScore + budgetScore + billScore + creditScore))
  );
  const gradeMeta = getGradeMeta(totalScore);

  const pillars = [
    {
      key: "savings",
      label: "Savings Rate",
      score: savingsScore,
      maxScore: 25,
      metric: savingsRatePct !== null ? `${savingsRatePct}%` : "N/A",
      note: savingsNote,
      color: "#10b981",
    },
    {
      key: "emergency",
      label: "Emergency Runway",
      score: emergencyScore,
      maxScore: 20,
      metric: runwayMonths !== null ? `${runwayMonths} mo` : "N/A",
      note: emergencyNote,
      color: "#2563eb",
    },
    {
      key: "budgets",
      label: "Budget Adherence",
      score: budgetScore,
      maxScore: 20,
      metric: activeBudgets.length > 0 ? `${activeBudgets.length} active` : "0 active",
      note: budgetNote,
      color: "#7c3aed",
    },
    {
      key: "bills",
      label: "Bill On-Time Streak",
      score: billScore,
      maxScore: 15,
      metric: overdueBills.length > 0 ? `${overdueBills.length} overdue` : "All on time",
      note: billNote,
      color: "#0284c7",
    },
    {
      key: "credit",
      label: "Credit Utilization",
      score: creditScore,
      maxScore: 20,
      metric: creditUtilization !== null ? `${creditUtilization.toFixed(1)}%` : "N/A",
      note: creditNote,
      color: "#d97706",
    },
  ];

  const priorityOrder = { high: 0, medium: 1, low: 2 };
  tips.sort((a, b) => (priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3));

  return {
    totalScore,
    grade: gradeMeta.grade,
    gradeLabel: gradeMeta.label,
    gradeColor: gradeMeta.color,
    pillars,
    metrics: {
      income90: round2(income90),
      expense90: round2(expense90),
      avgMonthlyExpense: round2(avgMonthlyExpense),
      savingsRatePct,
      liquidReserve,
      runwayMonths,
      overdueBillCount: overdueBills.length,
      creditUtilization,
      totalCreditLimit: round2(totalCreditLimit),
      totalCreditUsed: round2(totalCreditUsed),
    },
    tips: tips.slice(0, 6),
  };
};

module.exports = { computeFinancialHealthScore };
