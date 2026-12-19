import type { PhoneCountryRow } from "./phone-country-row";

const CODE = /^[A-Z]{2}$/;
const DIAL = /^[1-9]\d{0,2}$/;
const WHOLE = /^\d+$/;

/** Reads the Phone countries form. Shape only: the database checks every bound again (lengths, US stays on). */
export function parsePhoneCountry(get: (k: string) => string | null): PhoneCountryRow | { error: string } {
  const code = String(get("code") ?? "").trim().toUpperCase();
  const name = String(get("name") ?? "").trim();
  const dial = String(get("dial") ?? "").trim().replace(/^\+/, "");
  const nums = ["national_min", "national_max", "sort_order"].map((k) => String(get(k) ?? "").trim());
  if (!CODE.test(code)) return { error: "The country code is 2 letters, like GB." };
  if (!name) return { error: "Type the country's name." };
  if (!DIAL.test(dial)) return { error: "The dial code is 1 to 3 digits, like 44." };
  if (nums.some((n) => !WHOLE.test(n))) return { error: "Digit counts and order are whole numbers." };
  const [national_min, national_max, sort_order] = nums.map(Number) as [number, number, number];
  if (national_min > national_max) return { error: "The fewest digits can't be more than the most digits." };
  return { code, name, dial, national_min, national_max, sort_order, enabled: get("enabled") === "true" };
}
