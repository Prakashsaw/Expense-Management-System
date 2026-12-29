const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const CURRENCY_SYMBOLS = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "A$",
  SGD: "S$",
  JPY: "¥",
  AED: "AED ",
};

const getCurrencySymbol = (currency = "INR") =>
  CURRENCY_SYMBOLS[String(currency || "INR").toUpperCase()] || `${currency} `;

/**
 * Normalize & validate expense splits across Equal, Exact, Custom, and Percentage methods.
 * Guarantees rounding remainders land on the last split so sum === amount exactly.
 */
const normalizeSplits = ({
  amount,
  splitMethod = "Equal",
  members = [],
  splits = [],
  paidByUserId,
}) => {
  const totalAmount = round2(amount);
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error("Amount must be greater than 0.");
  }

  const activeMembers = members.filter((m) => m && m.isActive !== false);
  const memberMap = new Map(activeMembers.map((m) => [m.expenseAppUserId, m]));

  if (splitMethod === "Equal") {
    // Allow subset equal split if client passes participant IDs/splits; else all active members
    let targets = activeMembers;
    if (Array.isArray(splits) && splits.length > 0) {
      const subset = splits
        .map((s) => memberMap.get(s.expenseAppUserId || s))
        .filter(Boolean);
      if (subset.length > 0) {
        const seen = new Set();
        targets = subset.filter((m) => {
          if (seen.has(m.expenseAppUserId)) return false;
          seen.add(m.expenseAppUserId);
          return true;
        });
      }
    }

    if (targets.length === 0) {
      throw new Error("Select at least one active member to split the expense.");
    }

    const count = targets.length;
    const baseAmount = Math.floor((totalAmount / count) * 100) / 100;
    const remainder = round2(totalAmount - baseAmount * count);
    const basePct = Math.floor((100 / count) * 100) / 100;
    const pctRemainder = round2(100 - basePct * count);

    return targets.map((m, idx) => {
      const isLast = idx === count - 1;
      const isPayer = m.expenseAppUserId === paidByUserId;
      return {
        expenseAppUserId: m.expenseAppUserId,
        name: m.name,
        email: m.email,
        amount: round2(isLast ? baseAmount + remainder : baseAmount),
        percentage: round2(isLast ? basePct + pctRemainder : basePct),
        isPaid: isPayer,
        paidAt: isPayer ? new Date() : null,
      };
    });
  }

  if (!Array.isArray(splits) || splits.length === 0) {
    throw new Error(`Splits are required for ${splitMethod} split method.`);
  }

  if (splitMethod === "Percentage") {
    const cleaned = splits.map((s) => {
      const pct = round2(s.percentage);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        throw new Error("Split percentages must be between 0 and 100.");
      }
      const member = memberMap.get(s.expenseAppUserId);
      return {
        expenseAppUserId: s.expenseAppUserId,
        name: member?.name || s.name || "Member",
        email: member?.email || s.email || "",
        percentage: pct,
      };
    });

    const totalPct = round2(cleaned.reduce((acc, s) => acc + s.percentage, 0));
    if (Math.abs(totalPct - 100) > 0.1) {
      throw new Error(`Split percentages (${totalPct}%) must sum to 100%.`);
    }

    let running = 0;
    return cleaned.map((s, idx) => {
      const isLast = idx === cleaned.length - 1;
      const splitAmt = isLast
        ? round2(totalAmount - running)
        : round2((totalAmount * s.percentage) / 100);
      running = round2(running + splitAmt);
      const isPayer = s.expenseAppUserId === paidByUserId;
      return {
        ...s,
        amount: Math.max(0, splitAmt),
        isPaid: isPayer,
        paidAt: isPayer ? new Date() : null,
      };
    });
  }

  // Exact / Custom
  const cleaned = splits.map((s) => {
    const amt = round2(s.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      throw new Error("Split amounts cannot be negative.");
    }
    const member = memberMap.get(s.expenseAppUserId);
    const isPayer = s.expenseAppUserId === paidByUserId;
    return {
      expenseAppUserId: s.expenseAppUserId,
      name: member?.name || s.name || "Member",
      email: member?.email || s.email || "",
      amount: amt,
      percentage: totalAmount > 0 ? round2((amt / totalAmount) * 100) : 0,
      isPaid: isPayer,
      paidAt: isPayer ? new Date() : null,
    };
  });

  const sumAmt = round2(cleaned.reduce((acc, s) => acc + s.amount, 0));
  if (Math.abs(sumAmt - totalAmount) > 0.01) {
    throw new Error(
      `Split amounts (${sumAmt.toFixed(2)}) must equal total amount (${totalAmount.toFixed(2)}).`
    );
  }

  return cleaned;
};

/**
 * Single source of truth for group balances & simplified settlements.
 * Sign convention:
 *   balance = totalOwed - totalPaid - settledSent + settledReceived
 *   balance > 0  => member OWES money
 *   balance < 0  => member IS OWED money
 *   balance === 0 => settled
 */
const computeGroupBalances = ({
  members = [],
  expenses = [],
  settlements = [],
}) => {
  const map = new Map();

  const ensureEntry = (userObj) => {
    const id = userObj?.expenseAppUserId;
    if (!id) return null;
    if (!map.has(id)) {
      map.set(id, {
        expenseAppUserId: id,
        name: userObj.name || "Member",
        email: userObj.email || "",
        totalPaid: 0,
        totalOwed: 0,
        settledSent: 0,
        settledReceived: 0,
        balance: 0,
      });
    }
    return map.get(id);
  };

  // Seed all active group members
  for (const m of members) {
    if (m && m.isActive !== false) ensureEntry(m);
  }

  // Only unsettled active expenses contribute to outstanding balances
  let totalExpenses = 0;
  let unsettledExpensesCount = 0;
  let settledExpensesCount = 0;
  let totalSettledAmount = 0;
  const categoryTotals = {};

  for (const exp of expenses) {
    if (!exp || exp.isActive === false) continue;
    const amt = Number(exp.amount) || 0;
    totalExpenses = round2(totalExpenses + amt);
    const cat = exp.category || "Other";
    categoryTotals[cat] = round2((categoryTotals[cat] || 0) + amt);

    if (exp.isSettled) {
      settledExpensesCount++;
      totalSettledAmount = round2(totalSettledAmount + amt);
      continue;
    }

    unsettledExpensesCount++;
    const payer = ensureEntry(exp.paidBy);
    if (payer) payer.totalPaid = round2(payer.totalPaid + amt);

    for (const s of exp.splits || []) {
      const splitUser = ensureEntry(s);
      if (splitUser) {
        splitUser.totalOwed = round2(splitUser.totalOwed + (Number(s.amount) || 0));
      }
    }
  }

  // Net COMPLETED settlements directly into balances (handles partial settlements accurately!)
  let pendingSettlementsCount = 0;
  let completedSettlementsCount = 0;
  for (const st of settlements) {
    if (!st || st.isActive === false) continue;
    if (st.status === "Pending") {
      pendingSettlementsCount++;
      continue;
    }
    if (st.status !== "Completed") continue;
    completedSettlementsCount++;

    // Only net settlements NOT already linked to settled expenses (prevents double-counting)
    const hasLinkedSettledExpense =
      Array.isArray(st.expenseIds) &&
      st.expenseIds.length > 0 &&
      st.expenseIds.every((id) =>
        expenses.some((e) => e.expenseId === id && e.isSettled)
      );
    if (hasLinkedSettledExpense) continue;

    const amt = Number(st.amount) || 0;
    const from = ensureEntry(st.fromUser);
    const to = ensureEntry(st.toUser);
    if (from) from.settledSent = round2(from.settledSent + amt);
    if (to) to.settledReceived = round2(to.settledReceived + amt);
  }

  const balances = [];
  for (const entry of map.values()) {
    const raw =
      entry.totalOwed - entry.totalPaid - entry.settledSent + entry.settledReceived;
    entry.balance = Math.abs(raw) < 0.01 ? 0 : round2(raw);
    balances.push(entry);
  }

  // Track pairwise direct IOUs before greedy simplification (shows users how many transfers were saved!)
  const rawPairNet = new Map();
  for (const exp of expenses) {
    if (!exp || exp.isActive === false || exp.isSettled) continue;
    const payerId = exp.paidBy?.expenseAppUserId;
    if (!payerId) continue;
    for (const s of exp.splits || []) {
      const debtorId = s?.expenseAppUserId;
      const owedAmt = Number(s?.amount) || 0;
      if (!debtorId || debtorId === payerId || owedAmt <= 0.01) continue;
      const [a, b] = debtorId < payerId ? [debtorId, payerId] : [payerId, debtorId];
      const key = `${a}::${b}`;
      const delta = debtorId === a ? owedAmt : -owedAmt;
      rawPairNet.set(key, round2((rawPairNet.get(key) || 0) + delta));
    }
  }
  const rawDebtsCount = Array.from(rawPairNet.values()).filter((v) => Math.abs(v) > 0.01).length;

  // Greedy min-cash-flow debt simplification
  const debtors = balances
    .filter((b) => b.balance > 0.01)
    .map((b) => ({ ...b }))
    .sort((a, b) => b.balance - a.balance);
  const creditors = balances
    .filter((b) => b.balance < -0.01)
    .map((b) => ({ ...b }))
    .sort((a, b) => a.balance - b.balance);

  const suggestedSettlements = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const pay = round2(Math.min(d.balance, Math.abs(c.balance)));
    if (pay > 0.01) {
      suggestedSettlements.push({
        fromUser: {
          expenseAppUserId: d.expenseAppUserId,
          name: d.name,
          email: d.email,
        },
        toUser: {
          expenseAppUserId: c.expenseAppUserId,
          name: c.name,
          email: c.email,
        },
        amount: pay,
      });
      d.balance = round2(d.balance - pay);
      c.balance = round2(c.balance + pay);
    }
    if (d.balance <= 0.01) i++;
    if (Math.abs(c.balance) <= 0.01) j++;
  }

  const balancesByUser = {};
  for (const b of balances) balancesByUser[b.expenseAppUserId] = b;

  return {
    balances,
    balancesByUser,
    suggestedSettlements,
    categoryTotals: Object.entries(categoryTotals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    stats: {
      totalExpenses,
      totalExpenseCount: unsettledExpensesCount + settledExpensesCount,
      unsettledExpenses: unsettledExpensesCount,
      settledExpenses: settledExpensesCount,
      totalSettled: totalSettledAmount,
      pendingSettlements: pendingSettlementsCount,
      completedSettlements: completedSettlementsCount,
      rawDebtsCount,
      simplifiedCount: suggestedSettlements.length,
      transfersSaved: Math.max(0, rawDebtsCount - suggestedSettlements.length),
    },
  };
};

module.exports = {
  round2,
  CURRENCY_SYMBOLS,
  getCurrencySymbol,
  normalizeSplits,
  computeGroupBalances,
};
