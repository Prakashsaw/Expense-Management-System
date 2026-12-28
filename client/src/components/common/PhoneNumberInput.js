import React, { useState, useEffect } from "react";
import { Input, Select } from "antd";
import { PhoneOutlined } from "@ant-design/icons";
import "./PhoneNumberInput.css";

const { Option } = Select;

const getFlagEmoji = (countryCode) =>
  countryCode
    .toUpperCase()
    .split("")
    .map((char) => 127397 + char.charCodeAt())
    .reduce((acc, cp) => acc + String.fromCodePoint(cp), "");

// India pinned first as default, followed by common countries (synced with server/utils/phoneUtils.js)
export const COUNTRY_CODES = [
  { code: "+91",  country: "IN", name: "India",          min: 10, max: 10, pattern: /^[6-9]\d{9}$/, flag: getFlagEmoji("IN") },
  { code: "+1",   country: "US", name: "United States",  min: 10, max: 10, flag: getFlagEmoji("US") },
  { code: "+44",  country: "GB", name: "United Kingdom", min: 10, max: 10, flag: getFlagEmoji("GB") },
  { code: "+971", country: "AE", name: "UAE",            min: 9,  max: 9,  flag: getFlagEmoji("AE") },
  { code: "+65",  country: "SG", name: "Singapore",      min: 8,  max: 8,  flag: getFlagEmoji("SG") },
  { code: "+61",  country: "AU", name: "Australia",      min: 9,  max: 9,  flag: getFlagEmoji("AU") },
  { code: "+49",  country: "DE", name: "Germany",        min: 10, max: 11, flag: getFlagEmoji("DE") },
  { code: "+33",  country: "FR", name: "France",         min: 9,  max: 9,  flag: getFlagEmoji("FR") },
  { code: "+81",  country: "JP", name: "Japan",          min: 10, max: 10, flag: getFlagEmoji("JP") },
  { code: "+82",  country: "KR", name: "South Korea",    min: 9,  max: 10, flag: getFlagEmoji("KR") },
  { code: "+86",  country: "CN", name: "China",          min: 11, max: 11, flag: getFlagEmoji("CN") },
  { code: "+92",  country: "PK", name: "Pakistan",       min: 10, max: 10, flag: getFlagEmoji("PK") },
  { code: "+880", country: "BD", name: "Bangladesh",     min: 10, max: 10, flag: getFlagEmoji("BD") },
  { code: "+94",  country: "LK", name: "Sri Lanka",      min: 9,  max: 9,  flag: getFlagEmoji("LK") },
  { code: "+977", country: "NP", name: "Nepal",          min: 10, max: 10, flag: getFlagEmoji("NP") },
  { code: "+966", country: "SA", name: "Saudi Arabia",   min: 9,  max: 9,  flag: getFlagEmoji("SA") },
  { code: "+60",  country: "MY", name: "Malaysia",       min: 9,  max: 10, flag: getFlagEmoji("MY") },
  { code: "+62",  country: "ID", name: "Indonesia",      min: 9,  max: 12, flag: getFlagEmoji("ID") },
  { code: "+63",  country: "PH", name: "Philippines",    min: 10, max: 10, flag: getFlagEmoji("PH") },
  { code: "+64",  country: "NZ", name: "New Zealand",    min: 8,  max: 10, flag: getFlagEmoji("NZ") },
  { code: "+66",  country: "TH", name: "Thailand",       min: 9,  max: 9,  flag: getFlagEmoji("TH") },
  { code: "+84",  country: "VN", name: "Vietnam",        min: 9,  max: 10, flag: getFlagEmoji("VN") },
  { code: "+95",  country: "MM", name: "Myanmar",        min: 8,  max: 10, flag: getFlagEmoji("MM") },
  { code: "+31",  country: "NL", name: "Netherlands",    min: 9,  max: 9,  flag: getFlagEmoji("NL") },
  { code: "+32",  country: "BE", name: "Belgium",        min: 9,  max: 9,  flag: getFlagEmoji("BE") },
  { code: "+34",  country: "ES", name: "Spain",          min: 9,  max: 9,  flag: getFlagEmoji("ES") },
  { code: "+39",  country: "IT", name: "Italy",          min: 9,  max: 10, flag: getFlagEmoji("IT") },
  { code: "+41",  country: "CH", name: "Switzerland",    min: 9,  max: 9,  flag: getFlagEmoji("CH") },
  { code: "+45",  country: "DK", name: "Denmark",        min: 8,  max: 8,  flag: getFlagEmoji("DK") },
  { code: "+46",  country: "SE", name: "Sweden",         min: 9,  max: 9,  flag: getFlagEmoji("SE") },
  { code: "+47",  country: "NO", name: "Norway",         min: 8,  max: 8,  flag: getFlagEmoji("NO") },
  { code: "+48",  country: "PL", name: "Poland",         min: 9,  max: 9,  flag: getFlagEmoji("PL") },
  { code: "+30",  country: "GR", name: "Greece",         min: 10, max: 10, flag: getFlagEmoji("GR") },
  { code: "+351", country: "PT", name: "Portugal",       min: 9,  max: 9,  flag: getFlagEmoji("PT") },
  { code: "+353", country: "IE", name: "Ireland",        min: 9,  max: 9,  flag: getFlagEmoji("IE") },
  { code: "+358", country: "FI", name: "Finland",        min: 9,  max: 10, flag: getFlagEmoji("FI") },
  { code: "+90",  country: "TR", name: "Turkey",         min: 10, max: 10, flag: getFlagEmoji("TR") },
  { code: "+7",   country: "RU", name: "Russia",         min: 10, max: 10, flag: getFlagEmoji("RU") },
  { code: "+20",  country: "EG", name: "Egypt",          min: 10, max: 10, flag: getFlagEmoji("EG") },
  { code: "+27",  country: "ZA", name: "South Africa",   min: 9,  max: 9,  flag: getFlagEmoji("ZA") },
  { code: "+52",  country: "MX", name: "Mexico",         min: 10, max: 10, flag: getFlagEmoji("MX") },
  { code: "+55",  country: "BR", name: "Brazil",         min: 10, max: 11, flag: getFlagEmoji("BR") },
];

// Longest codes first so "+971" matches before "+9..."
const SORTED_BY_LENGTH = [...COUNTRY_CODES].sort(
  (a, b) => b.code.length - a.code.length
);

const DEFAULT_RULE = {
  code: "+91",
  name: "Selected country",
  min: 6,
  max: 15,
};

export const getPhoneRule = (countryCode = "+91") => {
  const normalized =
    countryCode && String(countryCode).startsWith("+")
      ? String(countryCode).trim()
      : `+${String(countryCode || "91").replace(/\D/g, "")}`;
  return COUNTRY_CODES.find((c) => c.code === normalized) || DEFAULT_RULE;
};

export const parsePhoneValue = (rawValue, defaultCode = "+91") => {
  if (!rawValue || rawValue === "Not Provided") {
    return { countryCode: defaultCode, number: "", fullNumber: "" };
  }
  const str = String(rawValue).trim();
  if (str.startsWith("+")) {
    const compact = str.replace(/[^\d+]/g, "");
    const found = SORTED_BY_LENGTH.find((c) => compact.startsWith(c.code));
    if (found) {
      const number = compact.slice(found.code.length);
      return {
        countryCode: found.code,
        number,
        fullNumber: number ? `${found.code}${number}` : "",
      };
    }
  }
  const digits = str.replace(/\D/g, "");
  // Handle legacy Indian numbers stored with leading "91" or "0"
  if (defaultCode === "+91" && digits.length === 12 && digits.startsWith("91")) {
    const nat = digits.slice(2);
    return { countryCode: "+91", number: nat, fullNumber: `+91${nat}` };
  }
  if (defaultCode === "+91" && digits.length === 11 && digits.startsWith("0")) {
    const nat = digits.slice(1);
    return { countryCode: "+91", number: nat, fullNumber: `+91${nat}` };
  }
  return {
    countryCode: defaultCode,
    number: digits,
    fullNumber: digits ? `${defaultCode}${digits}` : "",
  };
};

/**
 * Validates a phone value against the selected country's digit-count rules.
 * Returns { isEmpty, isValid, error, countryCode, number, fullNumber, rule }.
 */
export const validatePhoneValue = (rawValue, defaultCode = "+91", { required = false } = {}) => {
  const parsed = parsePhoneValue(rawValue, defaultCode);
  const rule = getPhoneRule(parsed.countryCode);

  if (!parsed.number) {
    return {
      ...parsed,
      rule,
      isEmpty: true,
      isValid: !required,
      error: required ? "Please enter your mobile number." : null,
    };
  }

  const lengthOk = parsed.number.length >= rule.min && parsed.number.length <= rule.max;
  const patternOk = rule.pattern ? rule.pattern.test(parsed.number) : /^\d+$/.test(parsed.number);
  const isValid = lengthOk && patternOk;

  let error = null;
  if (!isValid) {
    if (parsed.countryCode === "+91") {
      error = "Please enter a valid 10-digit Indian mobile number starting with 6–9.";
    } else {
      const countLabel =
        rule.min === rule.max ? `${rule.min}-digit` : `${rule.min} to ${rule.max}-digit`;
      error = `Please enter a valid ${countLabel} mobile number for ${rule.name} (${parsed.countryCode}).`;
    }
  }

  return {
    ...parsed,
    rule,
    isEmpty: false,
    isValid,
    error,
  };
};

/**
 * Formats any stored phone number (including legacy 10-digit strings without "+91")
 * consistently as "+91 8873323323" or "Not Provided".
 */
export const formatPhoneDisplay = (rawValue, fallbackCountryCode = "+91") => {
  if (!rawValue || String(rawValue).trim() === "" || rawValue === "Not Provided") {
    return "Not Provided";
  }
  const parsed = parsePhoneValue(rawValue, fallbackCountryCode || "+91");
  if (!parsed.number) return "Not Provided";
  return `${parsed.countryCode} ${parsed.number}`;
};

const PhoneNumberInput = ({
  value,
  onChange,
  placeholder,
  size = "large",
  className = "",
  disabled = false,
  prefix = <PhoneOutlined />,
  defaultCountryCode = "+91",
  showValidation = true,
  ...rest
}) => {
  const [selectedCountryCode, setSelectedCountryCode] = useState(defaultCountryCode);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!value || value === "Not Provided") {
      setPhoneNumber("");
      return;
    }
    const parsed = parsePhoneValue(value, defaultCountryCode);
    setSelectedCountryCode(parsed.countryCode);
    setPhoneNumber(parsed.number);
  }, [value, defaultCountryCode]);

  const activeRule = getPhoneRule(selectedCountryCode);

  const handleCountryCodeChange = (code) => {
    const newRule = getPhoneRule(code);
    const trimmedNumber = phoneNumber.slice(0, newRule.max);
    setSelectedCountryCode(code);
    setPhoneNumber(trimmedNumber);
    const fullNumber = trimmedNumber ? `${code}${trimmedNumber}` : "";
    onChange?.(fullNumber);
  };

  const handlePhoneNumberChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, activeRule.max);
    setPhoneNumber(digitsOnly);
    const fullNumber = digitsOnly ? `${selectedCountryCode}${digitsOnly}` : "";
    onChange?.(fullNumber);
  };

  const selectedCountry = COUNTRY_CODES.find(
    (c) => c.code === selectedCountryCode
  );

  const dynamicPlaceholder = placeholder || "Mobile number";

  const validation = phoneNumber
    ? validatePhoneValue(`${selectedCountryCode}${phoneNumber}`, selectedCountryCode)
    : null;

  const expectedLabel =
    activeRule.min === activeRule.max
      ? `${activeRule.min} digits`
      : `${activeRule.min}–${activeRule.max} digits`;

  return (
    <div className="phone-number-field-wrapper">
      <Input.Group compact className={`phone-number-input-group ${className}`}>
        <Select
          value={selectedCountryCode}
          onChange={handleCountryCodeChange}
          size={size}
          disabled={disabled}
          showSearch
          aria-label="Country code"
          filterOption={(input, option) => {
            const searchText = input.toLowerCase().trim();
            if (!searchText) return true;
            const country = COUNTRY_CODES.find((c) => c.code === option.value);
            if (!country) return false;
            return (
              country.code.includes(searchText) ||
              country.code.replace("+", "").includes(searchText) ||
              country.name.toLowerCase().includes(searchText) ||
              country.country.toLowerCase().includes(searchText)
            );
          }}
          optionLabelProp="label"
          className="country-code-select"
          title={selectedCountry?.name}
          dropdownMatchSelectWidth={240}
        >
          {COUNTRY_CODES.map((country) => (
            <Option
              key={`${country.country}-${country.code}`}
              value={country.code}
              label={
                <span className="selected-country-display">
                  <span className="country-flag">{country.flag}</span>
                  <span className="country-code">{country.code}</span>
                </span>
              }
              title={country.name}
            >
              <span className="country-option-content" title={country.name}>
                <span className="country-flag">{country.flag}</span>
                <span className="country-code">{country.code}</span>
                <span className="country-name-hover">{country.name}</span>
              </span>
            </Option>
          ))}
        </Select>
        <Input
          value={phoneNumber}
          onChange={handlePhoneNumberChange}
          onBlur={() => setTouched(true)}
          placeholder={dynamicPlaceholder}
          size={size}
          disabled={disabled}
          prefix={prefix}
          style={{ flex: 1, minWidth: 0 }}
          className="phone-number-input"
          maxLength={activeRule.max}
          inputMode="numeric"
          {...rest}
        />
      </Input.Group>
      {showValidation && phoneNumber.length > 0 && (
        <div
          className={`phone-inline-feedback ${
            validation?.isValid
              ? "is-valid"
              : touched || phoneNumber.length >= activeRule.min
              ? "is-error"
              : "is-hint"
          }`}
        >
          {validation?.isValid
            ? `Valid ${selectedCountry?.name || ""} number (${phoneNumber.length}/${activeRule.max} digits)`
            : touched || phoneNumber.length >= activeRule.min
            ? validation?.error
            : `${selectedCountry?.name || "Selected country"}: ${phoneNumber.length}/${expectedLabel}`}
        </div>
      )}
    </div>
  );
};

export default PhoneNumberInput;
