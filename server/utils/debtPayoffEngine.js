const round2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;

const MAX_MONTHS = 600; // 50-year hard safety cap prevents infinite loops

/**
 * Pure amortization schedule for a single loan/EMI.
 */
const computeSingleAmortization = ({
  balance,
  interestRateAnnual,
  monthlyPayment,
  extraMonthly = 0,
}) => {
  let remaining = Math.max(0, Number(balance) || 0);
  const monthlyRate = Math.max(0, Number(interestRateAnnual) || 0) / 100 / 12;
  const paymentTarget = Math.max(0, (Number(monthlyPayment) || 0) + (Number(extraMonthly) || 0));

  if (remaining <= 0) {
    return {
      months: 0,
      totalInterest: 0,
      totalPaid: 0,
      schedule: [],
      negativeAmortization: false,
    };
  }

  // Detect minimum payment below first month's interest
  const firstMonthInterest = remaining * monthlyRate;
  if (paymentTarget <= firstMonthInterest && monthlyRate > 0) {
    return {
      months: MAX_MONTHS,
      totalInterest: 0,
      totalPaid: 0,
      schedule: [],
      negativeAmortization: true,
    };
  }

  let totalInterest = 0;
  let totalPaid = 0;
  const schedule = [];
  let month = 0;

  while (remaining > 0.01 && month < MAX_MONTHS) {
    month += 1;
    const interest = remaining * monthlyRate;
    const rawPay = Math.min(paymentTarget, remaining + interest);
    const principal = rawPay - interest;
    remaining = Math.max(0, remaining - principal);
    totalInterest += interest;
    totalPaid += rawPay;

    // Keep first 360 rows cleanly to keep JSON lightweight
    if (schedule.length < 360) {
      schedule.push({
        month,
        payment: round2(rawPay),
        principal: round2(principal),
        interest: round2(interest),
        remainingBalance: round2(remaining),
      });
    }
  }

  return {
    months: month,
    totalInterest: round2(totalInterest),
    totalPaid: round2(totalPaid),
    schedule,
    negativeAmortization: remaining > 0.01,
  };
};

/**
 * Simulates multi-debt payoff using Snowball (smallest balance first)
 * OR Avalanche (highest APR first), rolling freed minimum payments into the next target.
 */
const simulateStrategy = (debts = [], strategy = "avalanche", extraMonthly = 0) => {
  const active = debts
    .map((d) => ({
      debtId: d.debtId,
      name: d.name,
      balance: Math.max(0, Number(d.balance) || 0),
      rate: Math.max(0, Number(d.interestRateAnnual) || 0) / 100 / 12,
      apr: Math.max(0, Number(d.interestRateAnnual) || 0),
      minPay: Math.max(0, Number(d.minimumPayment) || 0),
      paidOffMonth: null,
    }))
    .filter((d) => d.balance > 0.01);

  if (active.length === 0) {
    return {
      strategy,
      months: 0,
      totalInterest: 0,
      totalPaid: 0,
      timeline: [],
      payoffOrder: [],
      capped: false,
    };
  }

  const totalBaseMinimum = active.reduce((s, d) => s + d.minPay, 0);
  const totalMonthlyBudget = totalBaseMinimum + Math.max(0, Number(extraMonthly) || 0);

  let month = 0;
  let totalInterest = 0;
  let totalPaid = 0;
  const timeline = [
    {
      month: 0,
      label: "Now",
      totalRemaining: round2(active.reduce((s, d) => s + d.balance, 0)),
    },
  ];
  const payoffOrder = [];

  while (active.some((d) => d.balance > 0.01) && month < MAX_MONTHS) {
    month += 1;
    let budgetLeft = totalMonthlyBudget;

    // 1. Accrue monthly interest on all unpaid debts
    for (const d of active) {
      if (d.balance <= 0.01) continue;
      const interest = d.balance * d.rate;
      d.balance += interest;
      totalInterest += interest;
    }

    // 2. Pay minimum on every active debt first
    for (const d of active) {
      if (d.balance <= 0.01) continue;
      const pay = Math.min(d.minPay, d.balance, budgetLeft);
      d.balance -= pay;
      budgetLeft -= pay;
      totalPaid += pay;
      if (d.balance <= 0.01 && d.paidOffMonth === null) {
        d.balance = 0;
        d.paidOffMonth = month;
        payoffOrder.push({ debtId: d.debtId, name: d.name, month });
      }
    }

    // 3. Roll all remaining budget (extra + freed minimums) onto priority debt
    if (budgetLeft > 0.01) {
      const remaining = active.filter((d) => d.balance > 0.01);
      if (strategy === "snowball") {
        remaining.sort((a, b) => a.balance - b.balance || b.apr - a.apr);
      } else {
        remaining.sort((a, b) => b.apr - a.apr || a.balance - b.balance);
      }
      for (const target of remaining) {
        if (budgetLeft <= 0.01) break;
        const extraPay = Math.min(budgetLeft, target.balance);
        target.balance -= extraPay;
        budgetLeft -= extraPay;
        totalPaid += extraPay;
        if (target.balance <= 0.01 && target.paidOffMonth === null) {
          target.balance = 0;
          target.paidOffMonth = month;
          payoffOrder.push({ debtId: target.debtId, name: target.name, month });
        }
      }
    }

    const totalRemaining = round2(active.reduce((s, d) => s + d.balance, 0));
    timeline.push({
      month,
      label: `M${month}`,
      totalRemaining,
    });
  }

  // Downsample long timelines so Recharts stays crisp & snappy (max ~60 points)
  let chartTimeline = timeline;
  if (timeline.length > 60) {
    const step = Math.ceil(timeline.length / 60);
    chartTimeline = timeline.filter((_, idx) => idx === 0 || idx === timeline.length - 1 || idx % step === 0);
  }

  const capped = active.some((d) => d.balance > 0.01);

  return {
    strategy,
    months: month,
    totalInterest: round2(totalInterest),
    totalPaid: round2(totalPaid),
    timeline: chartTimeline,
    payoffOrder,
    capped,
  };
};

/**
 * Full comparison report: Baseline (no extra) vs Avalanche vs Snowball (with extra payment).
 */
const runDebtPayoffPlan = ({ debts = [], extraMonthly = 0 }) => {
  const safeExtra = Math.max(0, Number(extraMonthly) || 0);
  const totalBalance = round2(debts.reduce((s, d) => s + (Number(d.balance) || 0), 0));
  const totalMinimumPayment = round2(
    debts.reduce((s, d) => s + (Number(d.minimumPayment) || 0), 0)
  );
  const weightedApr =
    totalBalance > 0
      ? round2(
          debts.reduce(
            (s, d) => s + (Number(d.balance) || 0) * (Number(d.interestRateAnnual) || 0),
            0
          ) / totalBalance
        )
      : 0;

  const baseline = simulateStrategy(debts, "avalanche", 0);
  const avalanche = simulateStrategy(debts, "avalanche", safeExtra);
  const snowball = simulateStrategy(debts, "snowball", safeExtra);

  const interestSavedByAvalanche = round2(
    Math.max(0, baseline.totalInterest - avalanche.totalInterest)
  );
  const monthsSavedByAvalanche = Math.max(0, baseline.months - avalanche.months);
  const avalancheVsSnowballSavings = round2(snowball.totalInterest - avalanche.totalInterest);

  // Merge timeline points for side-by-side comparison chart
  const maxMonths = Math.max(
    avalanche.timeline[avalanche.timeline.length - 1]?.month || 0,
    snowball.timeline[snowball.timeline.length - 1]?.month || 0
  );
  const avMap = new Map(avalanche.timeline.map((p) => [p.month, p.totalRemaining]));
  const snMap = new Map(snowball.timeline.map((p) => [p.month, p.totalRemaining]));
  const monthsSet = [...new Set([...avMap.keys(), ...snMap.keys()])].sort((a, b) => a - b);

  let lastAv = totalBalance;
  let lastSn = totalBalance;
  const comparisonChart = monthsSet.map((m) => {
    if (avMap.has(m)) lastAv = avMap.get(m);
    if (snMap.has(m)) lastSn = snMap.get(m);
    return {
      month: m,
      label: m === 0 ? "Now" : `M${m}`,
      Avalanche: round2(lastAv),
      Snowball: round2(lastSn),
    };
  });

  // Per-debt baseline amortization preview
  const enrichedDebts = debts.map((raw) => {
    const d = raw.toObject ? raw.toObject() : { ...raw };
    const single = computeSingleAmortization({
      balance: d.balance,
      interestRateAnnual: d.interestRateAnnual,
      monthlyPayment: d.minimumPayment,
    });
    return {
      ...d,
      estimatedMonths: single.months,
      estimatedTotalInterest: single.totalInterest,
      negativeAmortization: single.negativeAmortization,
    };
  });

  return {
    debts: enrichedDebts,
    summary: {
      debtCount: debts.length,
      totalBalance,
      totalMinimumPayment,
      weightedApr,
      extraMonthly: round2(safeExtra),
      interestSavedByAvalanche,
      monthsSavedByAvalanche,
      avalancheVsSnowballSavings,
      recommendedStrategy: avalancheVsSnowballSavings >= 0 ? "avalanche" : "snowball",
      maxMonths,
    },
    baseline,
    avalanche,
    snowball,
    comparisonChart,
  };
};

module.exports = {
  computeSingleAmortization,
  simulateStrategy,
  runDebtPayoffPlan,
  round2,
};
