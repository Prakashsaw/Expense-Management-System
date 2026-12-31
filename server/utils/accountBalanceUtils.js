const LIABILITY_TYPES = new Set(["credit_card", "loan"]);

const round2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;

const isLiabilityAccount = (type) => LIABILITY_TYPES.has(String(type || "").toLowerCase());

/**
 * Computes live balances for all user accounts from `openingBalance` + ledger transactions.
 * Computing dynamically from the ledger guarantees edits/deletes never drift account balances.
 *
 * Sign conventions:
 * - Assets (`bank`, `cash`, `wallet`, `investment`):
 *     balance = openingBalance + Income - Expense + incomingTransfers - outgoingTransfers
 * - Liabilities (`credit_card`, `loan`):
 *     balance (amount owed) = openingBalance + Expense - Income + outgoingTransfers - incomingTransfers
 *     (e.g., paying a Credit Card bill is a Transfer FROM Bank TO Credit Card:
 *       Bank decreases, Credit Card debt owed decreases!)
 */
const computeAccountBalances = (accounts = [], transactions = []) => {
  const txCountMap = new Map();
  const deltaMap = new Map();

  const addDelta = (accountId, amount) => {
    if (!accountId) return;
    deltaMap.set(accountId, (deltaMap.get(accountId) || 0) + amount);
    txCountMap.set(accountId, (txCountMap.get(accountId) || 0) + 1);
  };

  const accountById = new Map();
  for (const acc of accounts) {
    accountById.set(acc.accountId, acc);
    deltaMap.set(acc.accountId, 0);
    txCountMap.set(acc.accountId, 0);
  }

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;

    const txType = String(tx.type || "").toLowerCase();
    const fromId = tx.accountId || null;
    const toId = tx.toAccountId || null;

    if (txType === "transfer" || tx.isTransfer) {
      // Outgoing from source account
      if (fromId && accountById.has(fromId)) {
        const src = accountById.get(fromId);
        addDelta(fromId, isLiabilityAccount(src.type) ? amt : -amt);
      }
      // Incoming to destination account
      if (toId && accountById.has(toId)) {
        const dst = accountById.get(toId);
        addDelta(toId, isLiabilityAccount(dst.type) ? -amt : amt);
      }
      continue;
    }

    if (fromId && accountById.has(fromId)) {
      const acc = accountById.get(fromId);
      const liability = isLiabilityAccount(acc.type);
      if (txType === "income") {
        addDelta(fromId, liability ? -amt : amt);
      } else if (txType === "expense") {
        addDelta(fromId, liability ? amt : -amt);
      }
    }
  }

  const enrichedAccounts = accounts.map((raw) => {
    const acc = raw.toObject ? raw.toObject() : { ...raw };
    const opening = Number(acc.openingBalance) || 0;
    const delta = deltaMap.get(acc.accountId) || 0;
    const liability = isLiabilityAccount(acc.type);
    const currentBalance = round2(opening + delta);
    const creditLimit = Number(acc.creditLimit) || 0;
    const utilizedAmount = liability ? Math.max(currentBalance, 0) : 0;
    const utilizationPct =
      acc.type === "credit_card" && creditLimit > 0
        ? Math.min(round2((utilizedAmount / creditLimit) * 100), 999)
        : 0;
    const availableCredit =
      acc.type === "credit_card" && creditLimit > 0
        ? round2(Math.max(creditLimit - utilizedAmount, 0))
        : 0;

    return {
      ...acc,
      isLiability: liability,
      currentBalance,
      txCount: txCountMap.get(acc.accountId) || 0,
      utilizationPct,
      availableCredit,
    };
  });

  let totalAssets = 0;
  let totalLiabilities = 0;
  let totalCreditLimit = 0;
  let totalCreditUsed = 0;
  const typeTotals = {
    bank: 0,
    cash: 0,
    wallet: 0,
    investment: 0,
    credit_card: 0,
    loan: 0,
  };

  for (const acc of enrichedAccounts) {
    if (acc.isArchived) continue;
    const bal = Number(acc.currentBalance) || 0;
    if (acc.isLiability) {
      totalLiabilities += bal;
      if (acc.type === "credit_card") {
        totalCreditLimit += Number(acc.creditLimit) || 0;
        totalCreditUsed += Math.max(bal, 0);
      }
    } else {
      totalAssets += bal;
    }
    if (Object.prototype.hasOwnProperty.call(typeTotals, acc.type)) {
      typeTotals[acc.type] = round2(typeTotals[acc.type] + bal);
    }
  }

  totalAssets = round2(totalAssets);
  totalLiabilities = round2(totalLiabilities);
  const netWorth = round2(totalAssets - totalLiabilities);
  const creditUtilization =
    totalCreditLimit > 0 ? round2((totalCreditUsed / totalCreditLimit) * 100) : 0;

  const typeBreakdown = [
    { type: "bank", label: "Bank Accounts", value: Math.max(typeTotals.bank, 0), isLiability: false },
    { type: "cash", label: "Cash", value: Math.max(typeTotals.cash, 0), isLiability: false },
    { type: "wallet", label: "Wallets", value: Math.max(typeTotals.wallet, 0), isLiability: false },
    { type: "investment", label: "Investments", value: Math.max(typeTotals.investment, 0), isLiability: false },
    { type: "credit_card", label: "Credit Cards", value: Math.max(typeTotals.credit_card, 0), isLiability: true },
    { type: "loan", label: "Loans & EMIs", value: Math.max(typeTotals.loan, 0), isLiability: true },
  ].filter((item) => item.value > 0);

  return {
    accounts: enrichedAccounts,
    netWorthSummary: {
      totalAssets,
      totalLiabilities,
      netWorth,
      totalCreditLimit: round2(totalCreditLimit),
      totalCreditUsed: round2(totalCreditUsed),
      creditUtilization,
      activeCount: enrichedAccounts.filter((a) => !a.isArchived).length,
      archivedCount: enrichedAccounts.filter((a) => a.isArchived).length,
    },
    typeBreakdown,
  };
};

module.exports = {
  LIABILITY_TYPES,
  isLiabilityAccount,
  computeAccountBalances,
  round2,
};
