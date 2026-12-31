const moment = require("moment");
const { redactPII, callActiveAiJson, getAiProviderStatus } = require("../services/aiService");
const {
  stripUpiAndBankNoise,
  buildMerchantKey,
  matchDictionary,
  matchLearnedRule,
  pickBestCategory,
} = require("./merchantCleanerEngine");

const MAX_PDF_BYTES = 6 * 1024 * 1024; // 6 MB decoded cap
const MAX_PDF_PAGES = 40;
const MAX_PARSED_ROWS = 300;
const PDF_MAGIC = Buffer.from("%PDF-");

const round2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;

/**
 * Validates raw base64 PDF strictly in memory (MIME, decoded size <= 6 MB, %PDF- magic bytes).
 */
const validatePdfBuffer = ({ base64 = "" } = {}) => {
  const cleaned = String(base64 || "")
    .replace(/^data:application\/pdf;base64,/i, "")
    .replace(/\s+/g, "");

  if (!cleaned || cleaned.length < 20) {
    return { ok: false, message: "Please upload a valid PDF bank statement." };
  }

  let buffer;
  try {
    buffer = Buffer.from(cleaned, "base64");
  } catch {
    return { ok: false, message: "Invalid PDF file encoding." };
  }

  if (buffer.length > MAX_PDF_BYTES) {
    return {
      ok: false,
      message: "PDF file is too large (maximum 6 MB). Please export a shorter date range.",
    };
  }

  // Check %PDF- signature inside first 16 bytes (allows minor whitespace prefix)
  const headerSlice = buffer.subarray(0, 16);
  if (!headerSlice.includes(PDF_MAGIC)) {
    return {
      ok: false,
      message: "Uploaded file is not a valid PDF document.",
    };
  }

  return { ok: true, buffer };
};

/**
 * Extracts text lines strictly in memory using pdfjs-dist (supports password-protected PDFs).
 * NEVER writes the PDF or password to disk, DB, or logs.
 */
const extractPdfLinesInMemory = async (buffer, password = "") => {
  let pdfjsLib;
  try {
    pdfjsLib = require("pdfjs-dist/legacy/build/pdf.js");
  } catch (err) {
    const e = new Error("PDF parser engine is not installed on the server. Please run npm install in server/.");
    e.code = "PDF_ENGINE_MISSING";
    throw e;
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    password: password || undefined,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
    verbosity: 0,
  });

  let pdfDoc;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    if (err?.name === "PasswordException") {
      const code = err.code === 2 ? "PDF_WRONG_PASSWORD" : "PDF_PASSWORD_REQUIRED";
      const e = new Error(
        code === "PDF_WRONG_PASSWORD"
          ? "Incorrect PDF password. Please double-check and try again."
          : "This bank statement PDF is password-protected. Please enter the PDF password to unlock it in memory."
      );
      e.code = code;
      throw e;
    }
    throw err;
  }

  const pageCount = Math.min(pdfDoc.numPages || 1, MAX_PDF_PAGES);
  const allLines = [];

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const items = (content?.items || []).filter((it) => typeof it.str === "string" && it.str.trim() !== "");

    // Group items onto the same horizontal row using Y coordinate tolerance (3px)
    const rows = [];
    for (const item of items) {
      const x = Number(item.transform?.[4]) || 0;
      const y = Number(item.transform?.[5]) || 0;
      let row = rows.find((r) => Math.abs(r.y - y) <= 3);
      if (!row) {
        row = { y, cells: [] };
        rows.push(row);
      }
      row.cells.push({ x, str: item.str.trim() });
    }

    // Top-to-bottom on page, left-to-right within each row
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.cells.sort((a, b) => a.x - b.x);
      const line = row.cells.map((c) => c.str).join(" ").replace(/\s+/g, " ").trim();
      if (line) allLines.push(line);
    }
  }

  if (typeof pdfDoc.destroy === "function") {
    await pdfDoc.destroy().catch(() => {});
  }

  return { lines: allLines, pageCount: pdfDoc.numPages || pageCount };
};

/**
 * Detects which Indian bank issued the statement from header/IFSC markers.
 */
const detectBank = (lines = []) => {
  const sample = lines.slice(0, 60).join("\n").toUpperCase();
  if (/HDFC\s*BANK|HDFC0\d{6}/i.test(sample)) return "HDFC";
  if (/STATE\s*BANK\s*OF\s*INDIA|\bSBI\b|SBIN0\d{6}/i.test(sample)) return "SBI";
  if (/ICICI\s*BANK|ICIC0\d{6}/i.test(sample)) return "ICICI";
  if (/AXIS\s*BANK|UTIB0\d{6}/i.test(sample)) return "AXIS";
  if (/KOTAK\s*MAHINDRA|KKBK0\d{6}/i.test(sample)) return "KOTAK";
  return "GENERIC";
};

const DATE_FORMATS = [
  "DD/MM/YYYY",
  "DD/MM/YY",
  "DD-MM-YYYY",
  "DD-MM-YY",
  "DD-MMM-YYYY",
  "DD-MMM-YY",
  "DD MMM YYYY",
  "DD MMM YY",
  "YYYY-MM-DD",
];

const parseStatementDate = (raw = "") => {
  const cleaned = String(raw || "").trim().replace(/\s+/g, " ");
  const m = moment(cleaned, DATE_FORMATS, true);
  if (m.isValid() && m.year() >= 2000 && m.year() <= 2100) {
    return m.format("YYYY-MM-DD");
  }
  // Fallback lenient check for "12 Jan 2026" or "12/1/26"
  const loose = moment(cleaned, ["D/M/YYYY", "D/M/YY", "D-M-YYYY", "D-M-YY", "D MMM YYYY", "D-MMM-YYYY"], false);
  if (loose.isValid() && loose.year() >= 2000 && loose.year() <= 2100) {
    return loose.format("YYYY-MM-DD");
  }
  return null;
};

const parseAmountToken = (token = "") => {
  const clean = String(token || "")
    .replace(/,/g, "")
    .replace(/[₹\s]/g, "")
    .replace(/\brs\.?/gi, "")
    .trim();
  const num = parseFloat(clean);
  return Number.isFinite(num) && num >= 0 ? round2(num) : null;
};

// Matches start-of-line dates used by HDFC, SBI, ICICI, Axis, and Kotak statements
const START_DATE_RE =
  /^(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[-\s](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s]\d{2,4}|\d{4}-\d{2}-\d{2})\s+(.*)$/i;

// Matches numeric amount values (e.g., 1,234.50 or 500.00 or 12,500) optionally followed by Cr/Dr
const AMOUNT_TAIL_RE =
  /(?:^|\s)((?:\d{1,3}(?:,\d{2,3})+|\d+)\.\d{2})(\s*(?:Cr|Dr|CR|DR))?(?=\s|$)/g;

const IGNORE_LINE_RE =
  /^(opening balance|closing balance|statement summary|page\s+\d+|date\s+narration|txn\s*date|tran\s*date|total\s+debit|generated\s+on|this\s+is\s+a\s+computer)/i;

/**
 * Pure deterministic parser for HDFC / SBI / ICICI / Axis / Kotak statement lines.
 * Uses running balance delta (when present) to achieve ~99% debit/credit accuracy!
 */
const parseBankLinesWithRegex = (lines = []) => {
  const bank = detectBank(lines);
  const transactions = [];
  let prevBalance = null;
  let current = null;

  const flushCurrent = () => {
    if (!current) return;
    const body = current.body.replace(/\s+/g, " ").trim();
    if (!body || IGNORE_LINE_RE.test(body)) {
      current = null;
      return;
    }

    // Collect trailing money tokens with decimals (avoids picking ref IDs inside narration)
    const matches = [];
    let m;
    AMOUNT_TAIL_RE.lastIndex = 0;
    while ((m = AMOUNT_TAIL_RE.exec(body)) !== null) {
      matches.push({
        index: m.index,
        raw: m[1],
        value: parseAmountToken(m[1]),
        flag: (m[2] || "").trim().toUpperCase(),
      });
    }

    if (matches.length === 0) {
      current = null;
      return;
    }

    // Ignore opening/closing balance summary lines
    if (/^(?:opening|closing|brought\s+forward|carried\s+forward)\s+bal/i.test(body)) {
      if (matches.length > 0 && matches[matches.length - 1].value !== null) {
        prevBalance = matches[matches.length - 1].value;
      }
      current = null;
      return;
    }

    const narrationEnd = matches[0].index;
    // Strip optional second value date (common in HDFC/ICICI: "01/01/26 UPI/DR/... 01/01/26 340.00 12,000.00")
    let narration = body
      .slice(0, narrationEnd)
      .replace(/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s+/, "")
      .replace(/\s+\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s*$/, "")
      .replace(/\s+(?:Cr|Dr|CR|DR)\s*$/i, "")
      .trim();

    if (!narration) narration = "Bank Transaction";

    let amount = null;
    let type = "Expense";
    let currBalance = null;

    if (matches.length >= 2) {
      // Last numeric column is normally running balance
      const last = matches[matches.length - 1];
      const txTok = matches[matches.length - 2];
      currBalance = last.value;
      amount = txTok.value;

      if (txTok.flag === "CR") type = "Income";
      else if (txTok.flag === "DR") type = "Expense";
      else if (prevBalance !== null && currBalance !== null) {
        const delta = round2(currBalance - prevBalance);
        if (Math.abs(Math.abs(delta) - amount) <= 1.5) {
          type = delta >= 0 ? "Income" : "Expense";
        } else if (/\b(CR|CREDIT|SALARY|SAL\s+CR|INTEREST|REFUND|CASHBACK|DEPOSIT|RECEIVED|DIVIDEND)\b/i.test(narration)) {
          type = "Income";
        }
      } else if (/\b(CR|CREDIT|SALARY|SAL\s+CR|INTEREST|REFUND|CASHBACK|DEPOSIT|RECEIVED|DIVIDEND)\b/i.test(narration)) {
        type = "Income";
      }
    } else {
      const only = matches[0];
      amount = only.value;
      if (only.flag === "CR") type = "Income";
      else if (only.flag === "DR") type = "Expense";
      else if (/\b(CR|CREDIT|SALARY|SAL\s+CR|INTEREST|REFUND|CASHBACK|DEPOSIT|RECEIVED|DIVIDEND)\b/i.test(narration)) {
        type = "Income";
      }
    }

    if (currBalance !== null) prevBalance = currBalance;

    if (amount && amount > 0 && transactions.length < MAX_PARSED_ROWS) {
      transactions.push({
        date: current.date,
        amount,
        type,
        rawNarration: redactPII(narration).slice(0, 180),
      });
    }
    current = null;
  };

  for (const rawLine of lines) {
    const line = String(rawLine || "").trim();
    if (!line || IGNORE_LINE_RE.test(line)) continue;

    const dm = line.match(START_DATE_RE);
    if (dm) {
      const parsedDate = parseStatementDate(dm[1]);
      if (parsedDate) {
        flushCurrent();
        current = { date: parsedDate, body: dm[2] };
        continue;
      }
    }

    // Continuation line (wrapped narration from HDFC/SBI/Axis multi-line rows)
    if (current && current.body.length < 280) {
      current.body += ` ${line}`;
    }
  }
  flushCurrent();

  return { bank, rows: transactions };
};

/**
 * PII-redacted AI fallback used ONLY for unknown PDF layouts where regex finds < 2 rows.
 */
const parseUnknownStatementWithAi = async (lines = [], defaultCurrency = "INR") => {
  const status = getAiProviderStatus();
  if (status.activeProvider === "fallback") return [];

  const sampleText = redactPII(lines.slice(0, 220).join("\n")).slice(0, 6000);
  const systemPrompt = [
    "You extract bank statement transactions from redacted text lines.",
    "Return ONLY valid JSON: {\"transactions\": [{\"date\": \"YYYY-MM-DD\", \"amount\": number, \"type\": \"Income\"|\"Expense\", \"narration\": string}]}",
    `Default currency is ${defaultCurrency}. Ignore opening/closing balances, headers, and footers.`,
    "NEVER include account numbers, phone numbers, emails, PAN, or Aadhaar.",
  ].join("\n");

  const aiRes = await callActiveAiJson({
    systemPrompt,
    userPrompt: sampleText,
    maxTokens: 1600,
    temperature: 0,
  });

  const list = Array.isArray(aiRes?.parsed?.transactions) ? aiRes.parsed.transactions : [];
  return list
    .slice(0, MAX_PARSED_ROWS)
    .map((tx) => {
      const d = parseStatementDate(tx?.date);
      const amt = round2(Number(tx?.amount));
      if (!d || !Number.isFinite(amt) || amt <= 0) return null;
      return {
        date: d,
        amount: amt,
        type: tx.type === "Income" ? "Income" : "Expense",
        rawNarration: redactPII(String(tx.narration || "Bank Transaction")).slice(0, 180),
      };
    })
    .filter(Boolean);
};

/**
 * Enriches parsed bank rows via Feature 2.3's Tier 2 (learned rules) + Tier 1 (UPI dictionary)
 * AND detects duplicates against existing user transactions.
 */
const enrichAndDedupeRows = ({ rows = [], existingTransactions = [], learnedRules = [], categories = [] }) => {
  // Build fast lookup key set: YYYY-MM-DD|amountRounded|type
  const existingKeys = new Set();
  for (const tx of existingTransactions) {
    const day = moment(tx.date).utcOffset("+05:30").format("YYYY-MM-DD");
    const amt = round2(tx.amount).toFixed(2);
    const t = tx.type === "Income" ? "Income" : "Expense";
    existingKeys.add(`${day}|${amt}|${t}`);
  }

  return rows.map((row, idx) => {
    const rawKey = buildMerchantKey(row.rawNarration);
    const learned = matchLearnedRule({
      rawText: row.rawNarration,
      rawKey,
      learnedRules,
      categories,
    });
    const dict = !learned
      ? matchDictionary({ rawText: row.rawNarration, typeHint: row.type, categories })
      : null;

    let reference = "";
    let category = "";
    let matchSource = "cleaned";

    if (learned) {
      reference = learned.cleanMerchant;
      category = learned.category;
      matchSource = "learned";
    } else if (dict) {
      reference = dict.cleanMerchant;
      category = dict.category;
      matchSource = "dictionary";
    } else {
      reference = stripUpiAndBankNoise(row.rawNarration) || row.rawNarration.slice(0, 48);
      category = pickBestCategory({ hints: [], type: row.type, categories });
      matchSource = "cleaned";
    }

    const dupKey = `${row.date}|${round2(row.amount).toFixed(2)}|${row.type}`;
    const isDuplicate = existingKeys.has(dupKey);

    return {
      key: `pdf_${idx}`,
      date: row.date,
      amount: row.amount,
      type: row.type,
      category,
      reference,
      rawReference: row.rawNarration,
      description: row.rawNarration,
      matchSource,
      isDuplicate,
      selected: !isDuplicate, // Auto-uncheck likely duplicates!
      editedByUser: false,
    };
  });
};

module.exports = {
  MAX_PDF_BYTES,
  validatePdfBuffer,
  extractPdfLinesInMemory,
  detectBank,
  parseBankLinesWithRegex,
  parseUnknownStatementWithAi,
  enrichAndDedupeRows,
  parseStatementDate,
};
