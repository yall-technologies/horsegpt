// SAAS-155 (P0): Pre-LLM PII/PHI redaction & post-LLM output PII-leak scanner.
// Pure server/test-safe module (no "server-only" import so node --test can run it directly).

export type PiiCategory =
  | "ssn"
  | "ein"
  | "credit_card"
  | "routing_number"
  | "bank_account"
  | "phone"
  | "email"
  | "dob";

export type PiiFinding = {
  category: PiiCategory;
  matchLength: number;
  index: number;
};

export type PiiGuardOptions = {
  allowEmail?: boolean;
  allowPhone?: boolean;
  allowDob?: boolean;
};

export type PiiRedactionResult = {
  redactedText: string;
  wasRedacted: boolean;
  findings: PiiFinding[];
  countsByCategory: Record<PiiCategory, number>;
};

export type PiiLeakSeverity = "none" | "warn" | "block";

export type PiiLeakScanResult = {
  leaked: boolean;
  severity: PiiLeakSeverity;
  sanitizedText: string;
  findings: PiiFinding[];
  blockedCategories: PiiCategory[];
};

const LUHN_MIN_DIGITS = 13;
const LUHN_MAX_DIGITS = 19;
const LUHN_RADIX = 10;
const LUHN_DOUBLE_THRESHOLD = 9;
const ABA_LENGTH = 9;
const ABA_MODULUS = 10;
const ABA_WEIGHT_A = 3;
const ABA_WEIGHT_B = 7;
const ABA_WEIGHT_C = 1;
const ABA_PREFIX_MAX_A = 12;
const ABA_PREFIX_MIN_B = 21;
const ABA_PREFIX_MAX_B = 32;
const ABA_PREFIX_MIN_C = 61;
const ABA_PREFIX_MAX_C = 72;
const ABA_PREFIX_SPECIAL = 80;
const RADIX_DECIMAL = 10;

const HIGH_RISK_CATEGORIES: ReadonlySet<PiiCategory> = new Set([
  "ssn",
  "ein",
  "credit_card",
  "routing_number",
  "bank_account",
]);

const REDACTION_TOKENS: Record<PiiCategory, string> = {
  ssn: "[REDACTED_SSN]",
  ein: "[REDACTED_EIN]",
  credit_card: "[REDACTED_CARD]",
  routing_number: "[REDACTED_ROUTING]",
  bank_account: "[REDACTED_ACCOUNT]",
  phone: "[REDACTED_PHONE]",
  email: "[REDACTED_EMAIL]",
  dob: "[REDACTED_DOB]",
};

const SSN_DASHED_RE = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;
const SSN_LABELED_RE =
  /\b(?:ssn|social\s+security(?:\s+number)?)\s*[:#=-]?\s*((?!000|666|9\d\d)\d{3}[\s-]?(?!00)\d{2}[\s-]?(?!0000)\d{4})\b/gi;
const EIN_LABELED_RE =
  /\b(?:ein|fein|tax\s*id|tin)\s*[:#=-]?\s*(\d{2}-\d{7})\b/gi;
const EIN_BARE_RE = /\b(?!00|07|08|09|17|18|19|28|29|49|69|70|78|79|89)\d{2}-\d{7}\b/g;
const CARD_CANDIDATE_RE = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g;
const ROUTING_LABELED_RE =
  /\b(?:routing(?:\s*(?:no|num|number|#))?|aba(?:\s*routing)?)\s*[:#=-]?\s*(\d{9})\b/gi;
const ACCOUNT_LABELED_RE =
  /\b(?:bank\s+account|account\s*(?:no|num|number|#)|acct(?:\s*#)?|iban)\s*[:#=-]?\s*([A-Z]{2}\d{2}[A-Z0-9]{10,30}|\d{6,17})\b/gi;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
// US/E.164 phone numbers; negative lookaround avoids matching ISO dates (e.g. 2026-12-22).
const PHONE_RE =
  /(?<!\d)(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;
const DOB_LABELED_RE =
  /\b(?:dob|date\s+of\s+birth|birth\s*date|born\s+on)\s*[:#=-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi;

function emptyCounts(): Record<PiiCategory, number> {
  return {
    ssn: 0,
    ein: 0,
    credit_card: 0,
    routing_number: 0,
    bank_account: 0,
    phone: 0,
    email: 0,
    dob: 0,
  };
}

export function isValidLuhn(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, "");
  if (digits.length < LUHN_MIN_DIGITS || digits.length > LUHN_MAX_DIGITS) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number.parseInt(digits[i] ?? "0", LUHN_RADIX);
    if (shouldDouble) {
      digit *= 2;
      if (digit > LUHN_DOUBLE_THRESHOLD) {
        digit -= LUHN_DOUBLE_THRESHOLD;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % LUHN_RADIX === 0;
}

export function isValidAbaRouting(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, "");
  if (digits.length !== ABA_LENGTH) {
    return false;
  }
  const prefix = Number.parseInt(digits.slice(0, 2), RADIX_DECIMAL);
  const validPrefix =
    (prefix >= 1 && prefix <= ABA_PREFIX_MAX_A) ||
    (prefix >= ABA_PREFIX_MIN_B && prefix <= ABA_PREFIX_MAX_B) ||
    (prefix >= ABA_PREFIX_MIN_C && prefix <= ABA_PREFIX_MAX_C) ||
    prefix === ABA_PREFIX_SPECIAL;
  if (!validPrefix) {
    return false;
  }
  const nums = Array.from(digits, (ch) => Number.parseInt(ch, RADIX_DECIMAL));
  const [d0 = 0, d1 = 0, d2 = 0, d3 = 0, d4 = 0, d5 = 0, d6 = 0, d7 = 0, d8 = 0] = nums;
  const checksum =
    ABA_WEIGHT_A * (d0 + d3 + d6) +
    ABA_WEIGHT_B * (d1 + d4 + d7) +
    ABA_WEIGHT_C * (d2 + d5 + d8);
  return checksum % ABA_MODULUS === 0;
}

function applyPattern(
  text: string,
  pattern: RegExp,
  category: PiiCategory,
  findings: PiiFinding[],
  counts: Record<PiiCategory, number>,
  validator?: (captured: string) => boolean,
  groupIndex?: number,
): string {
  const token = REDACTION_TOKENS[category];
  return text.replace(pattern, (...args: unknown[]) => {
    const fullMatch = String(args[0] ?? "");
    const target =
      groupIndex !== undefined && typeof args[groupIndex] === "string"
        ? String(args[groupIndex])
        : fullMatch;
    if (validator && !validator(target)) {
      return fullMatch;
    }
    const offset = typeof args[args.length - 2] === "number" ? Number(args[args.length - 2]) : 0;
    findings.push({ category, matchLength: target.length, index: offset });
    counts[category] += 1;
    if (groupIndex !== undefined && target !== fullMatch) {
      return fullMatch.replace(target, token);
    }
    return token;
  });
}

const CARD_FIRST_DIGITS = /^(?:3[47]\d{13}|[2456]\d{12}|[2456]\d{15}|[2456]\d{18})$/;

/** A payment card number: right length and first digits for a card, and the check digit works. Horse microchips have 15
 *  digits too, and one in ten passes the check digit alone, so the first digits matter. */
export function isCardNumber(raw: string): boolean {
  return CARD_FIRST_DIGITS.test(raw.replace(/\D/g, "")) && isValidLuhn(raw);
}

/** Pre-LLM PII/PHI redactor for prompts, RAG chunks, and tool arguments. */
export function redactPii(input: string, options: PiiGuardOptions = {}): PiiRedactionResult {
  const findings: PiiFinding[] = [];
  const counts = emptyCounts();
  let text = input;

  text = applyPattern(text, SSN_LABELED_RE, "ssn", findings, counts, undefined, 1);
  text = applyPattern(text, SSN_DASHED_RE, "ssn", findings, counts);
  text = applyPattern(text, EIN_LABELED_RE, "ein", findings, counts, undefined, 1);
  text = applyPattern(text, EIN_BARE_RE, "ein", findings, counts);
  text = applyPattern(text, CARD_CANDIDATE_RE, "credit_card", findings, counts, isCardNumber);
  text = applyPattern(
    text,
    ROUTING_LABELED_RE,
    "routing_number",
    findings,
    counts,
    isValidAbaRouting,
    1,
  );
  text = applyPattern(text, ACCOUNT_LABELED_RE, "bank_account", findings, counts, undefined, 1);

  if (!options.allowDob) {
    text = applyPattern(text, DOB_LABELED_RE, "dob", findings, counts, undefined, 1);
  }
  if (!options.allowEmail) {
    text = applyPattern(text, EMAIL_RE, "email", findings, counts);
  }
  if (!options.allowPhone) {
    text = applyPattern(text, PHONE_RE, "phone", findings, counts);
  }

  return {
    redactedText: text,
    wasRedacted: findings.length > 0,
    findings,
    countsByCategory: counts,
  };
}

/** Post-LLM output PII-leak scanner. Blocks high-risk PII/PHI leaks and sanitizes output. */
export function scanOutputForPiiLeak(
  output: string,
  options: PiiGuardOptions = {},
): PiiLeakScanResult {
  const result = redactPii(output, options);
  if (!result.wasRedacted) {
    return {
      leaked: false,
      severity: "none",
      sanitizedText: output,
      findings: [],
      blockedCategories: [],
    };
  }
  const blockedSet = new Set<PiiCategory>();
  for (const finding of result.findings) {
    if (HIGH_RISK_CATEGORIES.has(finding.category)) {
      blockedSet.add(finding.category);
    }
  }
  const blockedCategories = Array.from(blockedSet);
  const severity: PiiLeakSeverity = blockedCategories.length > 0 ? "block" : "warn";
  return {
    leaked: true,
    severity,
    sanitizedText: result.redactedText,
    findings: result.findings,
    blockedCategories,
  };
}
