// Cell numbers for sign-in and invites. Pure functions (relative imports only) so they can be unit-tested.
// Everything is stored and sent to Supabase in E.164: "+" then country code then number, 8 to 15 digits, e.g. +15125550123.

import { US, type Country } from "../../../core/phone/country.ts";

const BARE_2 = 2;
const BARE_3 = 3;
const BARE_4 = 4;
const BARE_5 = 5;
const BARE_6 = 6;
const BARE_8 = 8;
const BARE_10 = 10;
const BARE_11 = 11;
const BARE_12 = 12;
export { US, type Country };

export const DEFAULT_COUNTRY = US.code;
const countryOf = (code: string, countries: readonly Country[]): Country => countries.find((c) => c.code === code) ?? US;

// The listed country a full number belongs to (longest dial code wins), or null when none of the listed ones match.
export function countryOfNumber(e164: string, countries: readonly Country[]): Country | null {
  return [...countries].sort((a, b) => b.dial.length - a.dial.length).find((c) => e164.slice(1).startsWith(c.dial)) ?? null;
}

const NOT_TEXTED = "We can't text numbers in that country yet. Use a cell number from a country in the list.";

export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

const E164 = /^\+[1-9]\d{7,14}$/;
export const isE164 = (v: unknown): v is string => typeof v === "string" && E164.test(v);

// North American numbers: area code and exchange can't start with 0 or 1.
const nanpOk = (ten: string) => /^[2-9]\d{2}[2-9]\d{6}$/.test(ten);

// Turns what someone typed into E.164. A number typed with + or 00 is read as international;
// anything else is read in the picked country (a leading trunk 1 or 0 is dropped).
// Only countries in the list are accepted, typed with + or picked; the server passes the ones turned on.
export function normalizePhone(input: string, countryCode: string, countries: readonly Country[]): PhoneResult {
  const raw = String(input ?? "").trim();
  if (!raw) return { ok: false, error: "Type your cell number." };
  if (/\d\s*(ext|x)\.?\s*\d+$/i.test(raw)) return { ok: false, error: "Leave out the extension. Use a cell number that gets texts." };
  if (/[^\d\s()+.\-]/.test(raw) || raw.lastIndexOf("+") > 0) return { ok: false, error: "Use only numbers, like 512 555 0123." };
  const plus = raw.startsWith("+") || raw.startsWith("00");
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);
  if (plus) {
    const e164 = `+${digits}`;
    if (!E164.test(e164)) return { ok: false, error: "That number has too few or too many digits. Check it and try again." };
    if (digits.startsWith("1") && !nanpOk(digits.slice(1))) return { ok: false, error: "That isn't a working US or Canada number. Check the area code." };
    return countryOfNumber(e164, countries) ? { ok: true, e164 } : { ok: false, error: NOT_TEXTED };
  }
  if (!countries.some((x) => x.code === countryCode)) return { ok: false, error: NOT_TEXTED };
  const c = countryOf(countryCode, countries);
  if (c.dial === "1") {
    if (digits.length === BARE_11 && digits.startsWith("1")) digits = digits.slice(1);
    if (digits.length !== BARE_10) return { ok: false, error: "US and Canada numbers have 10 digits, like 512 555 0123." };
    if (!nanpOk(digits)) return { ok: false, error: "That isn't a working US or Canada number. Check the area code." };
    return { ok: true, e164: `+1${digits}` };
  }
  if (digits.startsWith(c.dial) && digits.length > c.national[1]) digits = digits.slice(c.dial.length);
  if (digits.startsWith("0")) digits = digits.slice(1);
  const [min, max] = c.national;
  if (digits.length < min || digits.length > max) return { ok: false, error: `That number has too few or too many digits for ${c.name}.` };
  const e164 = `+${c.dial}${digits}`;
  return E164.test(e164) ? { ok: true, e164 } : { ok: false, error: "Check the number and try again." };
}

// +15125550123 -> "+1 (512) 555-0123"; other countries: "+44 7700 900123" style groups.
export function formatPhone(e164: string, countries: readonly Country[] = [US]): string {
  if (!isE164(e164)) return e164;
  if (e164.startsWith("+1") && e164.length === BARE_12) return `+1 (${e164.slice(2, BARE_5)}) ${e164.slice(BARE_5, BARE_8)}-${e164.slice(BARE_8)}`;
  const c = countryOfNumber(e164, countries);
  const dial = c?.dial ?? e164.slice(1, BARE_3);
  const rest = e164.slice(1 + dial.length);
  return `+${dial} ${rest.replace(/(\d{3,4})(?=(\d{3,4})+$)/g, "$1 ").trim()}`;
}

// Only the last 4 digits, for "We texted a code to the number ending in 0123".
export const lastFour = (e164: string) => e164.replace(/\D/g, "").slice(-BARE_4);

// Supabase keeps auth.users.phone without the "+". Both forms compare equal here.
export const samePhone = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b) && String(a).replace(/\D/g, "") === String(b).replace(/\D/g, "");

// A typed or pasted code: keep the digits only, 6 at most.
export const cleanCode = (v: string) => String(v ?? "").replace(/\D/g, "").slice(0, BARE_6);
