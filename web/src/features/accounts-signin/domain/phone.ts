// Cell numbers for sign-in and invites. Pure functions (no imports) so they can be unit-tested.
// Everything is stored and sent to Supabase in E.164: "+" then country code then number, 8 to 15 digits, e.g. +15125550123.

export type Country = { code: string; name: string; dial: string; national: [number, number] };

// US first (the default), then the places riders most often text from. national = allowed digit count after the country code.
const US: Country = { code: "US", name: "United States", dial: "1", national: [10, 10] };
export const COUNTRIES: Country[] = [
  US,
  { code: "CA", name: "Canada", dial: "1", national: [10, 10] },
  { code: "MX", name: "Mexico", dial: "52", national: [10, 10] },
  { code: "AU", name: "Australia", dial: "61", national: [9, 9] },
  { code: "BR", name: "Brazil", dial: "55", national: [10, 11] },
  { code: "DE", name: "Germany", dial: "49", national: [10, 11] },
  { code: "FR", name: "France", dial: "33", national: [9, 9] },
  { code: "IE", name: "Ireland", dial: "353", national: [9, 9] },
  { code: "NZ", name: "New Zealand", dial: "64", national: [8, 10] },
  { code: "GB", name: "United Kingdom", dial: "44", national: [10, 10] },
];
export const DEFAULT_COUNTRY = "US";
export const countryOf = (code: string): Country => COUNTRIES.find((c) => c.code === code) ?? US;

export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

const E164 = /^\+[1-9]\d{7,14}$/;
export const isE164 = (v: unknown): v is string => typeof v === "string" && E164.test(v);

// North American numbers: area code and exchange can't start with 0 or 1.
const nanpOk = (ten: string) => /^[2-9]\d{2}[2-9]\d{6}$/.test(ten);

// Turns what someone typed into E.164. A number typed with + or 00 is read as international;
// anything else is read in the picked country (a leading trunk 1 or 0 is dropped).
export function normalizePhone(input: string, countryCode: string = DEFAULT_COUNTRY): PhoneResult {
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
    return { ok: true, e164 };
  }
  const c = countryOf(countryCode);
  if (c.dial === "1") {
    if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
    if (digits.length !== 10) return { ok: false, error: "US and Canada numbers have 10 digits, like 512 555 0123." };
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
export function formatPhone(e164: string): string {
  if (!isE164(e164)) return e164;
  if (e164.startsWith("+1") && e164.length === 12) return `+1 (${e164.slice(2, 5)}) ${e164.slice(5, 8)}-${e164.slice(8)}`;
  const c = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((x) => e164.slice(1).startsWith(x.dial));
  const dial = c?.dial ?? e164.slice(1, 3);
  const rest = e164.slice(1 + dial.length);
  return `+${dial} ${rest.replace(/(\d{3,4})(?=(\d{3,4})+$)/g, "$1 ").trim()}`;
}

// Only the last 4 digits, for "We texted a code to the number ending in 0123".
export const lastFour = (e164: string) => e164.replace(/\D/g, "").slice(-4);

// Supabase keeps auth.users.phone without the "+". Both forms compare equal here.
export const samePhone = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b) && String(a).replace(/\D/g, "") === String(b).replace(/\D/g, "");

// A typed or pasted code: keep the digits only, 6 at most.
export const cleanCode = (v: string) => String(v ?? "").replace(/\D/g, "").slice(0, 6);
