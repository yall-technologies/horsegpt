const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /\+?\d[\d\s().-]{8,}\d/g;

export type ScrubResult = { text: string; warned: boolean };

/** Edge PII scrubber for DMs and AI inputs. Replaces emails and phone numbers and warns the caller. */
export function scrubPii(input: string): ScrubResult {
  const text = input.replace(EMAIL, "[email]").replace(PHONE, "[phone]");
  return { text, warned: text !== input };
}
