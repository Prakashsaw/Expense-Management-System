const moment = require("moment");

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Normalizes noisy bank/UPI strings into a stable merchant fingerprint for grouping.
 * e.g. "UPI/DR/4298123/Netflix Auto-Debit 12-2026" -> "netflix"
 */
const normalizeMerchantText = (tx) => {
  const raw = String(tx?.refrence || tx?.description || tx?.category || "")
    .toLowerCase()
    .replace(/\b(upi|dr|cr|neft|imps|rtgs|pos|auto|manual run|recurring)\b/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (raw.length >= 3) {
    // Keep up to the first 3 meaningful tokens to tolerate trailing timestamps/months
    return raw.split(" ").slice(0, 3).join(" ");
  }

  return String(tx?.category || "expense")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const getDisplayMerchant = (tx) => {
  const preferred = String(tx?.refrence || tx?.description || "").trim();
  if (preferred) return preferred.slice(0, 60);
  return String(tx?.category || "Subscription").replace(/^(Income|Expense) in /i, "");
};

const detectFrequencyFromIntervals = (dayGaps) => {
  if (!Array.isArray(dayGaps) || dayGaps.length === 0) return null;
  const avg = dayGaps.reduce((a, b) => a + b, 0) / dayGaps.length;

  const ranges = [
    { frequency: "Weekly", min: 5.5, max: 8.5, perYear: 52 },
    { frequency: "Bi-weekly", min: 12, max: 16, perYear: 26 },
    { frequency: "Monthly", min: 25, max: 36, perYear: 12 },
    { frequency: "Quarterly", min: 82, max: 100, perYear: 4 },
    { frequency: "Yearly", min: 345, max: 385, perYear: 1 },
  ];

  const match = ranges.find((r) => avg >= r.min && avg <= r.max);
  if (!match) return null;

  // Require every gap to reasonably align with the detected cadence (prevents random noise)
  const consistent = dayGaps.every((g) => g >= match.min - 4 && g <= match.max + 4);
  if (!consistent) return null;

  return { frequency: match.frequency, perYear: match.perYear, avgGapDays: round2(avg) };
};

const advanceDateByFrequency = (dateValue, frequency) => {
  const m = moment.utc(dateValue).startOf("day");
  switch (frequency) {
    case "Weekly":
      return m.add(1, "week").toDate();
    case "Bi-weekly":
      return m.add(2, "weeks").toDate();
    case "Monthly":
      return m.add(1, "month").toDate();
    case "Quarterly":
      return m.add(3, "months").toDate();
    case "Yearly":
      return m.add(1, "year").toDate();
    default:
      return m.add(1, "month").toDate();
  }
};

/**
 * Rule-based Duplicate Transaction Detector.
 * Scans same-type, exact-amount, same-category entries occurring within 48 hours.
 */
const detectDuplicates = (transactions = []) => {
  const buckets = new Map();

  for (const tx of transactions) {
    if (!tx || !tx.transactionId || !tx.date) continue;
    const amt = round2(tx.amount);
    if (amt <= 0) continue;
    const key = `${String(tx.type || "").toLowerCase()}|${String(tx.category || "").toLowerCase()}|${amt.toFixed(2)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(tx);
  }

  const duplicates = [];

  for (const group of buckets.values()) {
    if (group.length < 2) continue;

    // Sort chronologically ascending
    const sorted = [...group].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    const flaggedIds = new Set();

    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const first = sorted[i];
        const second = sorted[j];
        if (flaggedIds.has(second.transactionId)) continue;

        const diffMs = Math.abs(
          new Date(second.date).getTime() - new Date(first.date).getTime()
        );
        const hoursApart = round2(diffMs / (1000 * 60 * 60));

        if (hoursApart > 48) break; // sorted ascending, no later match can be within 48h

        const descA = String(first.description || "").trim().toLowerCase();
        const descB = String(second.description || "").trim().toLowerCase();
        const refA = String(first.refrence || "").trim().toLowerCase();
        const refB = String(second.refrence || "").trim().toLowerCase();

        const exactTextMatch =
          (descA && descA === descB) || (refA && refA === refB);

        if (!exactTextMatch && hoursApart > 24) continue;

        const confidence = exactTextMatch ? "high" : "medium";
        const reason = exactTextMatch
          ? hoursApart === 0
            ? "Exact same entry recorded on the same day"
            : `Exact same entry within ${Math.round(hoursApart)}h`
          : hoursApart === 0
          ? "Same amount & category on the same day"
          : `Same amount & category within ${Math.round(hoursApart)}h`;

        flaggedIds.add(second.transactionId);

        duplicates.push({
          id: `${first.transactionId}__${second.transactionId}`,
          amount: round2(second.amount),
          type: second.type,
          category: second.category,
          hoursApart,
          confidence,
          reason,
          primary: {
            transactionId: first.transactionId,
            date: first.date,
            amount: round2(first.amount),
            description: first.description,
            refrence: first.refrence || "",
            category: first.category,
            type: first.type,
          },
          duplicate: {
            transactionId: second.transactionId,
            date: second.date,
            amount: round2(second.amount),
            description: second.description,
            refrence: second.refrence || "",
            category: second.category,
            type: second.type,
          },
        });
      }
    }
  }

  return duplicates.sort(
    (a, b) => new Date(b.duplicate.date).getTime() - new Date(a.duplicate.date).getTime()
  );
};

/**
 * Rule-based Repeating Subscription Detector.
 * Detects Expense patterns repeating Weekly / Bi-weekly / Monthly / Quarterly / Yearly
 * within +/-5% amount tolerance, flags price hikes, and matches existing Recurring Rules.
 */
const detectSubscriptions = (transactions = [], existingRecurringRules = []) => {
  const cutoffMs = moment.utc().subtract(18, "months").startOf("day").valueOf();
  const expenses = transactions.filter(
    (tx) =>
      tx &&
      tx.type === "Expense" &&
      Number(tx.amount) > 0 &&
      tx.date &&
      new Date(tx.date).getTime() >= cutoffMs
  );

  const buckets = new Map();
  for (const tx of expenses) {
    const merchantKey = normalizeMerchantText(tx);
    const catKey = String(tx.category || "").toLowerCase();
    const bucketKey = `${catKey}|${merchantKey}`;
    if (!buckets.has(bucketKey)) buckets.set(bucketKey, []);
    buckets.get(bucketKey).push(tx);
  }

  const subscriptions = [];

  for (const [bucketKey, items] of buckets.entries()) {
    if (items.length < 2) continue;

    // Sort chronologically ascending
    const sorted = [...items].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    // Deduplicate same-day identical charges before checking intervals
    const uniqueByDay = [];
    for (const tx of sorted) {
      const dayKey = moment.utc(tx.date).format("YYYY-MM-DD");
      const prev = uniqueByDay[uniqueByDay.length - 1];
      if (!prev || moment.utc(prev.date).format("YYYY-MM-DD") !== dayKey) {
        uniqueByDay.push(tx);
      }
    }
    if (uniqueByDay.length < 2) continue;

    // Check amount consistency (+/- 5% tolerance against median/latest)
    const amounts = uniqueByDay.map((tx) => round2(tx.amount));
    const avgAmount = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const minAmount = Math.min(...amounts);
    const maxAmount = Math.max(...amounts);

    // Allow up to 15% span only to catch price hikes; otherwise keep strict +/-5% median band
    const spanRatio = avgAmount > 0 ? (maxAmount - minAmount) / avgAmount : 0;
    if (spanRatio > 0.15) continue;

    // Calculate day gaps between consecutive charges
    const dayGaps = [];
    for (let i = 1; i < uniqueByDay.length; i++) {
      const diffDays = moment
        .utc(uniqueByDay[i].date)
        .startOf("day")
        .diff(moment.utc(uniqueByDay[i - 1].date).startOf("day"), "days");
      dayGaps.push(diffDays);
    }

    const cadence = detectFrequencyFromIntervals(dayGaps);
    if (!cadence) continue;

    const latest = uniqueByDay[uniqueByDay.length - 1];
    const previous = uniqueByDay[uniqueByDay.length - 2];
    const latestAmt = round2(latest.amount);
    const prevAmt = round2(previous.amount);
    const priceDeltaPct =
      prevAmt > 0 ? round2(((latestAmt - prevAmt) / prevAmt) * 100) : 0;
    const priceIncreased = priceDeltaPct >= 2;

    const monthlyCost = round2((latestAmt * cadence.perYear) / 12);
    const annualCost = round2(latestAmt * cadence.perYear);

    const displayName = getDisplayMerchant(latest);
    const normalizedName = normalizeMerchantText(latest);

    // Match against user's active recurring rules to avoid suggesting duplicates
    const matchingRule = existingRecurringRules.find((rule) => {
      if (!rule || rule.completed) return false;
      const ruleTitleNorm = normalizeMerchantText({ refrence: rule.title });
      const sameCategory =
        String(rule.category || "").toLowerCase() ===
        String(latest.category || "").toLowerCase();
      const closeAmount =
        latestAmt > 0 && Math.abs(Number(rule.amount) - latestAmt) / latestAmt <= 0.08;
      return (
        (ruleTitleNorm && normalizedName && ruleTitleNorm === normalizedName) ||
        (sameCategory && closeAmount && rule.frequency === cadence.frequency)
      );
    });

    // Calculate next expected charge date (roll forward if latest + gap is already past)
    let nextExpected = advanceDateByFrequency(latest.date, cadence.frequency);
    const todayMs = moment.utc().startOf("day").valueOf();
    let rollGuard = 0;
    while (nextExpected.getTime() < todayMs && rollGuard < 12) {
      nextExpected = advanceDateByFrequency(nextExpected, cadence.frequency);
      rollGuard++;
    }

    subscriptions.push({
      id: bucketKey,
      name: displayName,
      category: latest.category,
      frequency: cadence.frequency,
      avgGapDays: cadence.avgGapDays,
      latestAmount: latestAmt,
      previousAmount: prevAmt,
      averageAmount: round2(avgAmount),
      monthlyCost,
      annualCost,
      occurrences: uniqueByDay.length,
      lastChargedAt: latest.date,
      nextExpectedDate: nextExpected,
      priceIncreased,
      priceDeltaPct,
      alreadyAutomated: Boolean(matchingRule),
      recurringRuleId: matchingRule?.recurringId || null,
      history: uniqueByDay.slice(-6).reverse().map((tx) => ({
        transactionId: tx.transactionId,
        date: tx.date,
        amount: round2(tx.amount),
      })),
    });
  }

  return subscriptions.sort((a, b) => b.annualCost - a.annualCost);
};

/**
 * Runs both detectors and produces a unified dashboard-ready summary.
 */
const runSmartAudit = ({ transactions = [], recurringRules = [] }) => {
  const duplicates = detectDuplicates(transactions);
  const subscriptions = detectSubscriptions(transactions, recurringRules);

  const potentialDuplicateAmount = round2(
    duplicates.reduce((sum, d) => sum + (Number(d.amount) || 0), 0)
  );
  const monthlySubTotal = round2(
    subscriptions.reduce((sum, s) => sum + (Number(s.monthlyCost) || 0), 0)
  );
  const annualSubTotal = round2(
    subscriptions.reduce((sum, s) => sum + (Number(s.annualCost) || 0), 0)
  );
  const untrackedSubCount = subscriptions.filter((s) => !s.alreadyAutomated).length;
  const priceHikeCount = subscriptions.filter((s) => s.priceIncreased).length;

  return {
    duplicates,
    subscriptions,
    summary: {
      scannedTransactions: transactions.length,
      duplicateCount: duplicates.length,
      potentialDuplicateAmount,
      subscriptionCount: subscriptions.length,
      untrackedSubCount,
      priceHikeCount,
      monthlySubTotal,
      annualSubTotal,
    },
  };
};

module.exports = {
  normalizeMerchantText,
  detectFrequencyFromIntervals,
  detectDuplicates,
  detectSubscriptions,
  runSmartAudit,
};
