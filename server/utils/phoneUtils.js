const COUNTRY_PHONE_RULES = {
  "+91":  { country: "India",          min: 10, max: 10, pattern: /^[6-9]\d{9}$/ },
  "+1":   { country: "United States",  min: 10, max: 10 },
  "+44":  { country: "United Kingdom", min: 10, max: 10 },
  "+971": { country: "UAE",            min: 9,  max: 9  },
  "+65":  { country: "Singapore",      min: 8,  max: 8  },
  "+61":  { country: "Australia",      min: 9,  max: 9  },
  "+49":  { country: "Germany",        min: 10, max: 11 },
  "+33":  { country: "France",         min: 9,  max: 9  },
  "+81":  { country: "Japan",          min: 10, max: 10 },
  "+82":  { country: "South Korea",    min: 9,  max: 10 },
  "+86":  { country: "China",          min: 11, max: 11 },
  "+92":  { country: "Pakistan",       min: 10, max: 10 },
  "+880": { country: "Bangladesh",     min: 10, max: 10 },
  "+94":  { country: "Sri Lanka",      min: 9,  max: 9  },
  "+977": { country: "Nepal",          min: 10, max: 10 },
  "+966": { country: "Saudi Arabia",   min: 9,  max: 9  },
  "+60":  { country: "Malaysia",       min: 9,  max: 10 },
  "+62":  { country: "Indonesia",      min: 9,  max: 12 },
  "+63":  { country: "Philippines",    min: 10, max: 10 },
  "+64":  { country: "New Zealand",    min: 8,  max: 10 },
  "+66":  { country: "Thailand",       min: 9,  max: 9  },
  "+84":  { country: "Vietnam",        min: 9,  max: 10 },
  "+95":  { country: "Myanmar",        min: 8,  max: 10 },
  "+31":  { country: "Netherlands",    min: 9,  max: 9  },
  "+32":  { country: "Belgium",        min: 9,  max: 9  },
  "+34":  { country: "Spain",          min: 9,  max: 9  },
  "+39":  { country: "Italy",          min: 9,  max: 10 },
  "+41":  { country: "Switzerland",    min: 9,  max: 9  },
  "+45":  { country: "Denmark",        min: 8,  max: 8  },
  "+46":  { country: "Sweden",         min: 9,  max: 9  },
  "+47":  { country: "Norway",         min: 8,  max: 8  },
  "+48":  { country: "Poland",         min: 9,  max: 9  },
  "+30":  { country: "Greece",         min: 10, max: 10 },
  "+351": { country: "Portugal",       min: 9,  max: 9  },
  "+353": { country: "Ireland",        min: 9,  max: 9  },
  "+358": { country: "Finland",        min: 9,  max: 10 },
  "+90":  { country: "Turkey",         min: 10, max: 10 },
  "+7":   { country: "Russia",         min: 10, max: 10 },
  "+20":  { country: "Egypt",          min: 10, max: 10 },
  "+27":  { country: "South Africa",   min: 9,  max: 9  },
  "+52":  { country: "Mexico",         min: 10, max: 10 },
  "+55":  { country: "Brazil",         min: 10, max: 11 },
};

const KNOWN_DIAL_CODES = Object.keys(COUNTRY_PHONE_RULES).sort(
  (a, b) => b.length - a.length
);

const DEFAULT_RULE = { country: "Selected country", min: 6, max: 15 };

const getPhoneRule = (countryCode = "+91") => {
  const normalized =
    countryCode && String(countryCode).startsWith("+")
      ? String(countryCode).trim()
      : `+${String(countryCode || "91").replace(/\D/g, "")}`;
  return COUNTRY_PHONE_RULES[normalized] || DEFAULT_RULE;
};

const buildPhoneValidationMessage = (countryCode, rule) => {
  if (countryCode === "+91") {
    return "Please enter a valid 10-digit Indian mobile number starting with 6–9.";
  }
  const countLabel =
    rule.min === rule.max ? `${rule.min}-digit` : `${rule.min} to ${rule.max}-digit`;
  return `Please enter a valid ${countLabel} mobile number for ${rule.country} (${countryCode}).`;
};

/**
 * Parses a phone input (either E.164 like "+918873323323" or separate countryCode + digits)
 * into structured, normalized fields with per-country digit count validation.
 */
const parsePhoneInput = (rawPhone, rawCountryCode = "+91") => {
  const defaultCode =
    rawCountryCode && String(rawCountryCode).startsWith("+")
      ? String(rawCountryCode).trim()
      : rawCountryCode
      ? `+${String(rawCountryCode).replace(/\D/g, "")}`
      : "+91";

  if (!rawPhone || String(rawPhone).trim() === "" || rawPhone === "Not Provided") {
    const rule = getPhoneRule(defaultCode || "+91");
    return {
      countryCode: defaultCode || "+91",
      nationalNumber: "",
      fullNumber: "",
      displayNumber: "Not Provided",
      isEmpty: true,
      isValid: false,
      isIndian: (defaultCode || "+91") === "+91",
      minDigits: rule.min,
      maxDigits: rule.max,
      errorMessage: null,
    };
  }

  const trimmed = String(rawPhone).trim();
  let countryCode = defaultCode || "+91";
  let nationalDigits = "";

  if (trimmed.startsWith("+")) {
    const compact = trimmed.replace(/[^\d+]/g, "");
    const matchedCode = KNOWN_DIAL_CODES.find((code) => compact.startsWith(code));
    if (matchedCode) {
      countryCode = matchedCode;
      nationalDigits = compact.slice(matchedCode.length);
    } else {
      nationalDigits = compact.replace(/\D/g, "");
    }
  } else {
    const digits = trimmed.replace(/\D/g, "");
    if (countryCode === "+91" && digits.length === 12 && digits.startsWith("91")) {
      nationalDigits = digits.slice(2);
    } else if (countryCode === "+91" && digits.length === 11 && digits.startsWith("0")) {
      nationalDigits = digits.slice(1);
    } else {
      nationalDigits = digits;
    }
  }

  const rule = getPhoneRule(countryCode);
  const isIndian = countryCode === "+91";
  const lengthOk = nationalDigits.length >= rule.min && nationalDigits.length <= rule.max;
  const patternOk = rule.pattern ? rule.pattern.test(nationalDigits) : /^\d+$/.test(nationalDigits);
  const isValid = nationalDigits.length > 0 && lengthOk && patternOk;

  return {
    countryCode,
    nationalNumber: nationalDigits,
    fullNumber: nationalDigits ? `${countryCode}${nationalDigits}` : "",
    displayNumber: nationalDigits ? `${countryCode} ${nationalDigits}` : "Not Provided",
    isEmpty: nationalDigits.length === 0,
    isValid,
    isIndian,
    minDigits: rule.min,
    maxDigits: rule.max,
    errorMessage:
      nationalDigits.length === 0 || isValid
        ? null
        : buildPhoneValidationMessage(countryCode, rule),
  };
};

module.exports = {
  COUNTRY_PHONE_RULES,
  KNOWN_DIAL_CODES,
  getPhoneRule,
  parsePhoneInput,
};
