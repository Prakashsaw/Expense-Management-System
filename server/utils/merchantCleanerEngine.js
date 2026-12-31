const { redactPII } = require("../services/aiService");

/**
 * Curated Indian & global merchant/UPI dictionary (Tier 1 — $0 instant matching).
 * Maps lowercase regex patterns to canonical clean merchant names, types, and category hints.
 */
const MERCHANT_DICTIONARY = [
  // Food & Dining
  { pattern: /\bzomato\b/i, merchant: "Zomato", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bswiggy\b(?!.*instamart)/i, merchant: "Swiggy", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bdominos?\b/i, merchant: "Domino's Pizza", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bmcdonald'?s?\b/i, merchant: "McDonald's", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bkfc\b/i, merchant: "KFC", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bburger\s*king\b/i, merchant: "Burger King", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bpizza\s*hut\b/i, merchant: "Pizza Hut", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bsubway\b/i, merchant: "Subway", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bstarbucks\b/i, merchant: "Starbucks", type: "Expense", hint: ["food", "cafe", "dining"] },
  { pattern: /\bcafe\s*coffee\s*day|\bccd\b/i, merchant: "Cafe Coffee Day", type: "Expense", hint: ["food", "cafe", "dining"] },
  { pattern: /\bchai\s*point\b/i, merchant: "Chai Point", type: "Expense", hint: ["food", "cafe", "dining"] },
  { pattern: /\bchaayos\b/i, merchant: "Chaayos", type: "Expense", hint: ["food", "cafe", "dining"] },
  { pattern: /\bhaldirams?\b/i, merchant: "Haldiram's", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\bbarbeque\s*nation|\bbbq\s*nation\b/i, merchant: "Barbeque Nation", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\beato?\s*club|\beatclub\b/i, merchant: "EatClub", type: "Expense", hint: ["food", "dining"] },
  { pattern: /\brestaurant|\bbakery|\bbiryani|\bsweets?\b|\bcafe\b/i, merchant: null, type: "Expense", hint: ["food", "dining"] },

  // Groceries & Quick Commerce
  { pattern: /\bblinkit|\bgrofers\b/i, merchant: "Blinkit", type: "Expense", hint: ["grocer", "food"] },
  { pattern: /\bzepto\b/i, merchant: "Zepto", type: "Expense", hint: ["grocer", "food"] },
  { pattern: /\binstamart\b/i, merchant: "Swiggy Instamart", type: "Expense", hint: ["grocer", "food"] },
  { pattern: /\bbig\s*basket|\bbbdaily\b/i, merchant: "BigBasket", type: "Expense", hint: ["grocer", "food"] },
  { pattern: /\bd\s*mart|\bdmart\b/i, merchant: "DMart", type: "Expense", hint: ["grocer", "shopping"] },
  { pattern: /\bjiomart\b/i, merchant: "JioMart", type: "Expense", hint: ["grocer", "shopping"] },
  { pattern: /\breliance\s*fresh|\breliance\s*smart\b/i, merchant: "Reliance Smart", type: "Expense", hint: ["grocer", "shopping"] },
  { pattern: /\bmore\s*supermarket|\bmore\s*retail\b/i, merchant: "More Supermarket", type: "Expense", hint: ["grocer"] },
  { pattern: /\bmilk\s*basket|\bcountry\s*delight\b/i, merchant: "Country Delight", type: "Expense", hint: ["grocer", "food"] },
  { pattern: /\bgrocery|groceries|supermarket|kirana|veggies|fruits\b/i, merchant: null, type: "Expense", hint: ["grocer", "food"] },

  // Transport, Fuel & Commute
  { pattern: /\buber\b/i, merchant: "Uber", type: "Expense", hint: ["transport", "travel"] },
  { pattern: /\bola\s*cabs?|\bolacabs?\b|\bola\b/i, merchant: "Ola", type: "Expense", hint: ["transport", "travel"] },
  { pattern: /\brapido\b/i, merchant: "Rapido", type: "Expense", hint: ["transport", "travel"] },
  { pattern: /\bnamma\s*yatri\b/i, merchant: "Namma Yatri", type: "Expense", hint: ["transport", "travel"] },
  { pattern: /\bbmrc|\bdmrc|\bmetro\s*rail|\bmetro\b/i, merchant: "Metro Rail", type: "Expense", hint: ["transport", "travel"] },
  { pattern: /\bfastag|\bnhai\s*toll|\btoll\b/i, merchant: "FASTag Toll", type: "Expense", hint: ["transport", "travel"] },
  { pattern: /\bhp\s*petrol|\bhpcl|\bhindustan\s*petroleum\b/i, merchant: "HPCL Fuel", type: "Expense", hint: ["transport", "fuel"] },
  { pattern: /\bbpcl|\bbharat\s*petroleum\b/i, merchant: "BPCL Fuel", type: "Expense", hint: ["transport", "fuel"] },
  { pattern: /\biocl|\bindian\s*oil\b/i, merchant: "IndianOil Fuel", type: "Expense", hint: ["transport", "fuel"] },
  { pattern: /\bshell\s*india|\bpetrol|\bdiesel|\bfuel\b/i, merchant: null, type: "Expense", hint: ["transport", "fuel"] },

  // Travel & Booking
  { pattern: /\birctc\b/i, merchant: "IRCTC", type: "Expense", hint: ["travel", "transport"] },
  { pattern: /\bredbus\b/i, merchant: "redBus", type: "Expense", hint: ["travel", "transport"] },
  { pattern: /\bmakemytrip|\bmmt\b/i, merchant: "MakeMyTrip", type: "Expense", hint: ["travel"] },
  { pattern: /\bgoibibo\b/i, merchant: "Goibibo", type: "Expense", hint: ["travel"] },
  { pattern: /\bcleartrip\b/i, merchant: "Cleartrip", type: "Expense", hint: ["travel"] },
  { pattern: /\bindigo|\b6e\s*airlines?\b/i, merchant: "IndiGo", type: "Expense", hint: ["travel"] },
  { pattern: /\bair\s*india\b/i, merchant: "Air India", type: "Expense", hint: ["travel"] },
  { pattern: /\bvistara|\bakasa\s*air|\bspicejet\b/i, merchant: null, type: "Expense", hint: ["travel"] },
  { pattern: /\boyo\b|\bairbnb\b|\bbooking\.com\b/i, merchant: null, type: "Expense", hint: ["travel"] },

  // Shopping & Retail
  { pattern: /\bamazon\s*pay|\bamazon\b|\bamzn\b/i, merchant: "Amazon", type: "Expense", hint: ["shopping"] },
  { pattern: /\bflipkart\b/i, merchant: "Flipkart", type: "Expense", hint: ["shopping"] },
  { pattern: /\bmyntra\b/i, merchant: "Myntra", type: "Expense", hint: ["shopping"] },
  { pattern: /\bajio\b/i, merchant: "AJIO", type: "Expense", hint: ["shopping"] },
  { pattern: /\bnykaa\b/i, merchant: "Nykaa", type: "Expense", hint: ["shopping"] },
  { pattern: /\bmeesho\b/i, merchant: "Meesho", type: "Expense", hint: ["shopping"] },
  { pattern: /\bdecathlon\b/i, merchant: "Decathlon", type: "Expense", hint: ["shopping"] },
  { pattern: /\bikea\b/i, merchant: "IKEA", type: "Expense", hint: ["shopping"] },
  { pattern: /\bcroma\b/i, merchant: "Croma", type: "Expense", hint: ["shopping"] },
  { pattern: /\breliance\s*digital\b/i, merchant: "Reliance Digital", type: "Expense", hint: ["shopping"] },
  { pattern: /\blenskart\b/i, merchant: "Lenskart", type: "Expense", hint: ["shopping", "medical"] },
  { pattern: /\bfirstcry\b/i, merchant: "FirstCry", type: "Expense", hint: ["shopping"] },
  { pattern: /\bzudio|\bwestside|\bpantaloons|\bh&m|\bzara\b/i, merchant: null, type: "Expense", hint: ["shopping"] },

  // Bills, Telecom & Utilities
  { pattern: /\bairtel\b/i, merchant: "Airtel", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\breliance\s*jio|\bjio\s*fiber|\bjio\s*prepaid|\bjio\s*postpaid|\bjio\b/i, merchant: "Jio", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\bvodafone|\bvi\s*prepaid|\bvi\s*postpaid\b/i, merchant: "Vi Telecom", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\bbsnl\b/i, merchant: "BSNL", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\bact\s*fibernet|\bhathway|\bexcitel\b/i, merchant: "Broadband Bill", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\btata\s*power\b/i, merchant: "Tata Power", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\bbescom\b/i, merchant: "BESCOM", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\badani\s*electricity\b/i, merchant: "Adani Electricity", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\bmseb|\bmahavitaran|\bbses|\btsspdcl|\buppcl\b/i, merchant: "Electricity Bill", type: "Expense", hint: ["bill", "util"] },
  { pattern: /\belectricity|water\s*bill|gas\s*bill|indane|hp\s*gas|bharat\s*gas|piped\s*gas|mgl|igl\b/i, merchant: null, type: "Expense", hint: ["bill", "util"] },
  { pattern: /\brecharge|broadband|dth|tata\s*play|dish\s*tv|bbps\b/i, merchant: null, type: "Expense", hint: ["bill", "util"] },
  { pattern: /\bcred\s*(?:club|pay)?\b/i, merchant: "CRED", type: "Expense", hint: ["bill"] },

  // Rent & Housing
  { pattern: /\bnobroker\b/i, merchant: "NoBroker", type: "Expense", hint: ["rent"] },
  { pattern: /\bhouse\s*rent|\brent\s*pay|\bflat\s*rent|\broom\s*rent|\brent\b/i, merchant: null, type: "Expense", hint: ["rent"] },
  { pattern: /\bmygate|\bapnacomplex|\bsociety\s*maint/i, merchant: "Society Maintenance", type: "Expense", hint: ["rent", "bill"] },

  // Subscriptions & Entertainment
  { pattern: /\bnetflix\b/i, merchant: "Netflix", type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\bspotify\b/i, merchant: "Spotify", type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\bprime\s*video|\bamazon\s*prime\b/i, merchant: "Amazon Prime", type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\bhotstar|\bjiocinema|\bjiohotstar\b/i, merchant: "JioHotstar", type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\byoutube\s*premium|\byoutube\b/i, merchant: "YouTube Premium", type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\bapple\s*(?:services|com|music|icloud|one)\b/i, merchant: "Apple Services", type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\bgoogle\s*play|\bgoogle\s*one|\bgoogle\s*storage\b/i, merchant: "Google Services", type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\bsony\s*liv|\bzee5\b/i, merchant: null, type: "Expense", hint: ["entertainment", "bill"] },
  { pattern: /\bbookmyshow\b/i, merchant: "BookMyShow", type: "Expense", hint: ["entertainment"] },
  { pattern: /\bpvr|\binox|\bcinepolis\b/i, merchant: null, type: "Expense", hint: ["entertainment"] },

  // Medical, Pharmacy & Fitness
  { pattern: /\bapollo\s*(?:pharmacy|hospital|24)?\b/i, merchant: "Apollo Healthcare", type: "Expense", hint: ["medical", "health"] },
  { pattern: /\b1mg|\btata\s*1mg\b/i, merchant: "Tata 1mg", type: "Expense", hint: ["medical", "health"] },
  { pattern: /\bpharmeasy\b/i, merchant: "PharmEasy", type: "Expense", hint: ["medical", "health"] },
  { pattern: /\bnetmeds\b/i, merchant: "Netmeds", type: "Expense", hint: ["medical", "health"] },
  { pattern: /\bpracto\b/i, merchant: "Practo", type: "Expense", hint: ["medical", "health"] },
  { pattern: /\bcult\.?fit|\bcure\.?fit|\bgym\b/i, merchant: "Cult.fit / Gym", type: "Expense", hint: ["medical", "health"] },
  { pattern: /\bhospital|clinic|pharmacy|medical|chemist|diagnostics|pathology|lab\s*test\b/i, merchant: null, type: "Expense", hint: ["medical", "health"] },

  // Education
  { pattern: /\budemy\b/i, merchant: "Udemy", type: "Expense", hint: ["education"] },
  { pattern: /\bcoursera\b/i, merchant: "Coursera", type: "Expense", hint: ["education"] },
  { pattern: /\bunacademy|\bbyju|\bphysicswallah|\bupgrad\b/i, merchant: null, type: "Expense", hint: ["education"] },
  { pattern: /\btuition|school\s*fee|college\s*fee|exam\s*fee\b/i, merchant: null, type: "Expense", hint: ["education"] },

  // Insurance & Investments (common bank narrations)
  { pattern: /\blic\s*india|\blic\s*of\s*india|\blic\b/i, merchant: "LIC Insurance", type: "Expense", hint: ["bill", "insurance", "other"] },
  { pattern: /\bzerodha|\bkite\b|\bcoin\s*by\s*zerodha\b/i, merchant: "Zerodha", type: "Expense", hint: ["investment", "other"] },
  { pattern: /\bgroww\b/i, merchant: "Groww", type: "Expense", hint: ["investment", "other"] },
  { pattern: /\bkuvera|\bindmoney|\bupstox|\bangel\s*one\b/i, merchant: null, type: "Expense", hint: ["investment", "other"] },

  // Income keywords
  { pattern: /\bsalary|payroll|\bsal\s*cr\b/i, merchant: "Salary", type: "Income", hint: ["salary"] },
  { pattern: /\bfreelance|consulting\s*fee|client\s*pay\b/i, merchant: null, type: "Income", hint: ["freelance", "business"] },
  { pattern: /\bdividend|int(?:erest)?\s*cr|fd\s*interest|sb\s*int\b/i, merchant: "Interest / Dividend", type: "Income", hint: ["investment", "other"] },
  { pattern: /\bcashback|refund|reversal\b/i, merchant: "Cashback / Refund", type: "Income", hint: ["other"] },
];

const toTitleCase = (str = "") =>
  String(str)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (w.length <= 2 && /^[a-z]+$/.test(w)) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");

/**
 * Strips messy Indian UPI / NEFT / IMPS / POS / bank narration noise so we get
 * a clean merchant label AND a stable normalized key for per-user rule learning.
 */
const stripUpiAndBankNoise = (raw = "") => {
  let s = redactPII(String(raw || ""));
  // Replace separators with spaces
  s = s.replace(/[|\\/_]+/g, " ");
  // Remove leading banking prefixes
  s = s.replace(
    /^\s*(?:UPI|IMPS|NEFT|RTGS|POS|ATM|ACH|ECS|NACH|MMT|BIL|CMS|BY|TO|INB|MOB|PAY|MB|SI|AUTOPAY)\b[\s-]*/gi,
    ""
  );
  // Remove repeated DR/CR tokens & transaction markers
  s = s.replace(/\b(?:DR|CR|DEBIT|CREDIT|TXN|TRN|REF|UTR|RRN|VPA|P2M|P2A|P2P|QR|MERCHANT|PAYMENT|PAID|TRANSFER|TO|FROM|VIA|ON|OKAXIS|OKHDFCBANK|OKICICI|OKSBI|YBL|IBL|AXL|PAYTM|PAYTMQR|APL|UPI|SBI|HDFC|ICICI|AXIS|KOTAK|BOB|PNB|YESB|IDFC|INDUSIND|FEDERAL|BARB|CNRB|SBIN|UTIB|HDFCBANK|ICICIBANK|AIRTELPAYMENTS|JIO)\b/gi, " ");
  // Remove corporate suffixes & noise punctuation
  s = s.replace(/\b(?:PVT|LTD|PRIVATE|LIMITED|INC|LLP|INDIA|SOLUTIONS|TECHNOLOGIES|ENTERPRISES|SERVICES|STORES|ONLINE|COM|IN|NET|ORG)\b/gi, " ");
  // Remove bracketed placeholders like [UPI], [PHONE], [ACCOUNT]
  s = s.replace(/\[(?:UPI|PHONE|EMAIL|ACCOUNT|PAN)\]/gi, " ");
  // Remove pure numbers / long hex IDs / trailing codes
  s = s.replace(/\b\d[\w-]*\d\b/g, " ");
  s = s.replace(/\b\d+\b/g, " ");
  s = s.replace(/[^A-Za-z&'.\s-]/g, " ");
  s = s.replace(/[-.]{2,}/g, " ");
  s = s.replace(/\s+/g, " ").trim();

  // Keep concise (first 4 meaningful words)
  const words = s.split(" ").filter((w) => w.length >= 2 || w === "&");
  return toTitleCase(words.slice(0, 4).join(" ")).slice(0, 60);
};

/**
 * Generates a stable uppercase lookup key for saving/matching per-user learned merchant rules.
 */
const buildMerchantKey = (raw = "") => {
  const cleaned = stripUpiAndBankNoise(raw);
  const base = cleaned || String(raw || "").replace(/[^A-Za-z0-9\s]/g, " ");
  return base.toUpperCase().replace(/\s+/g, " ").trim().slice(0, 80);
};

/**
 * Matches a hint keyword array against the user's allowed categories list safely.
 */
const pickBestCategory = ({ hints = [], type = "Expense", categories = [] }) => {
  const typePool = categories.filter(
    (c) => !c.type || c.type === "Both" || c.type === type
  );
  const pool = typePool.length > 0 ? typePool : categories;

  for (const h of hints) {
    const match = pool.find((c) => String(c.name || "").toLowerCase().includes(h));
    if (match) return match.name;
  }

  const fallbackOther = pool.find((c) => /other|misc/i.test(c.name || ""));
  if (fallbackOther) return fallbackOther.name;
  return pool[0]?.name || (type === "Income" ? "Income in Other" : "Expense in Other");
};

/**
 * Matches a raw transaction string against Tier 1 (curated dictionary).
 */
const matchDictionary = ({ rawText, typeHint, categories }) => {
  const text = String(rawText || "");
  for (const entry of MERCHANT_DICTIONARY) {
    if (entry.pattern.test(text)) {
      const resolvedType =
        typeHint === "Income" || typeHint === "Expense" ? typeHint : entry.type;
      const cleanMerchant =
        entry.merchant || stripUpiAndBankNoise(text) || "Unknown Merchant";
      const category = pickBestCategory({
        hints: entry.hint,
        type: resolvedType,
        categories,
      });
      return {
        cleanMerchant,
        type: resolvedType,
        category,
        confidence: 0.92,
      };
    }
  }
  return null;
};

/**
 * Matches a raw transaction string against Tier 2 (user's learned MongoDB rules).
 */
const matchLearnedRule = ({ rawText, rawKey, learnedRules = [], categories = [] }) => {
  if (!learnedRules.length || !rawKey) return null;

  // Exact normalized key match first
  let hit = learnedRules.find((r) => r.rawKey === rawKey);
  if (!hit) {
    const upperRaw = String(rawText || "").toUpperCase();
    // Substring match for rules with meaningful length (>= 4 chars)
    hit = learnedRules.find(
      (r) =>
        r.rawKey &&
        r.rawKey.length >= 4 &&
        (rawKey.includes(r.rawKey) || upperRaw.includes(r.rawKey))
    );
  }
  if (!hit) return null;

  const allowedNames = new Set(categories.map((c) => c.name));
  const category = allowedNames.size === 0 || allowedNames.has(hit.category)
    ? hit.category
    : pickBestCategory({ hints: [], type: hit.type || "Expense", categories });

  return {
    ruleId: hit._id,
    rawKey: hit.rawKey,
    cleanMerchant: hit.cleanMerchant,
    category,
    type: hit.type === "Income" ? "Income" : "Expense",
    confidence: 0.99,
  };
};

module.exports = {
  MERCHANT_DICTIONARY,
  stripUpiAndBankNoise,
  buildMerchantKey,
  pickBestCategory,
  matchDictionary,
  matchLearnedRule,
};
