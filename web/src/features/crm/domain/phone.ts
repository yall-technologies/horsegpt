import { formatPhone } from "@features/accounts-signin";

const US_WITH_ONE = /^1\d{10}$/;
const LOCAL_DIGITS = 10;

/** Saved digits as a person reads them. */
export const phoneShown = (digits: string): string => (US_WITH_ONE.test(digits) ? formatPhone(`+${digits}`).replace("+1 ", "") : digits);
export const telHref = (digits: string): string => `tel:${digits.length > LOCAL_DIGITS ? "+" : ""}${digits}`;
