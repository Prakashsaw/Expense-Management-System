const KNOWN_DIAL_CODES = [
  "+977", "+971", "+966", "+880", "+358", "+353", "+351",
  "+95", "+94", "+92", "+91", "+90", "+86", "+84", "+82", "+81",
  "+66", "+65", "+64", "+63", "+62", "+61", "+60",
  "+55", "+52", "+49", "+48", "+47", "+46", "+45", "+44", "+41",
  "+39", "+34", "+33", "+32", "+31", "+30", "+27", "+20",
  "+7", "+1",
];

/**
 * Parses a phone input (either E.164 like "+918873323323" or separate countryCode + digits)
 * into structured, normalized fields.
 */
const parsePhoneInput = (rawPhone, rawCountryCode = "+91") => {
  const defaultCode =
    rawCountryCode && String(rawCountryCode).startsWith("+")
      ? String(rawCountryCode).trim()
      : rawCountryCode
      ? `+${String(rawCountryCode).replace(/\D/g, "")}`
      : "+91";

  if (!rawPhone || String(rawPhone).trim() === "" || rawPhone === "Not Provided") {
    return {
      countryCode: defaultCode || "+91",
      nationalNumber: "",
      fullNumber: "",
      isEmpty: true,
      isValid: false,
      isIndian: (defaultCode || "+91") === "+91",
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

  const isIndian = countryCode === "+91";
  const isValid = isIndian
    ? /^[6-9]\d{9}$/.test(nationalDigits)
    : /^\d{6,15}$/.test(nationalDigits);

  return {
    countryCode,
    nationalNumber: nationalDigits,
    fullNumber: nationalDigits ? `${countryCode}${nationalDigits}` : "",
    isEmpty: nationalDigits.length === 0,
    isValid,
    isIndian,
  };
};

module.exports = {
  KNOWN_DIAL_CODES,
  parsePhoneInput,
};
