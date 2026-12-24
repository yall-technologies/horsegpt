const MAX_DIGITS = 8;

/** A USDOT number as plain digits, or null. Takes "USDOT 1234567" and "#1234567" too. */
export function usdotNumber(typed: string): string | null {
  const n = typed.replace(/^\s*(us\s*)?dot\s*/i, "").replace(/[\s#.:-]/g, "").replace(/^0+/, "");
  return /^\d+$/.test(n) && n.length <= MAX_DIGITS ? n : null;
}
