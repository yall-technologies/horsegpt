const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// US-style numbers only. A loose digit run also matched ISO dates such as 2026-12-22.
const PHONE = /(?<!\d)(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/g;

export type ScrubResult = { text: string; warned: boolean };

/** Edge PII scrubber for DMs and AI inputs. Replaces emails and phone numbers and warns the caller. */
export function scrubPii(input: string): ScrubResult {
  const text = input.replace(EMAIL, "[email]").replace(PHONE, "[phone]");
  return { text, warned: text !== input };
}
