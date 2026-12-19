// Coggins scan: what the AI reads off a Coggins (EIA) test, and how it becomes one care record. Pure, no secrets;
// unit-tested in tests/unit/coggins-scan.test.mjs. The member always checks the fields and taps Save: nothing is
// saved from the AI alone.
import { z } from "zod";
import { cogginsExpiry } from "../../../../lib/vaccines.ts";

/** The marker line the test stand-in model looks for (scripts/mock-services.mjs). */
export const COGGINS_TASK = "[HorseGPT vision task: coggins]";

export const COGGINS_SYSTEM = `${COGGINS_TASK}
You read one Coggins (Equine Infectious Anemia, EIA) test report: a photo or a PDF, from any lab or GlobalVetLink.
Copy what is printed. Never guess: leave a field empty ("") when it is not printed or you can't read it.
Dates as YYYY-MM-DD. test_date = the day the blood was drawn (collection date); if only a lab or result date is printed, use it and say so in notes.
expires_on only if an expiry date is printed. result = "negative", "positive" or "" exactly as printed.
is_coggins = false if this is not a Coggins / EIA test report.`;

const s = (max: number) => z.string().max(max).catch("");
export const CogginsReading = z.object({
  is_coggins: z.boolean().catch(true),
  horse_name: s(120),
  test_date: s(20),
  expires_on: s(20),
  result: s(20),
  lab: s(160),
  accession_no: s(60),
  vet_name: s(120),
  notes: s(300),
});
export type CogginsReading = z.infer<typeof CogginsReading>;

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
/** A real calendar day as YYYY-MM-DD, or null. Also takes US style 3/14/2026 or 03-14-26. */
export function cleanDate(v: string | null | undefined): string | null {
  const t = String(v ?? "").trim();
  let y: number, m: number, d: number;
  const iso = YMD.exec(t);
  const us = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (iso) { const [, yy = "", mm = "", dd = ""] = iso; y = +yy; m = +mm; d = +dd; }
  else if (us) { const [, mm = "", dd = "", yy = ""] = us; m = +mm; d = +dd; y = yy.length === 2 ? 2000 + +yy : +yy; }
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 1990) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export type CogginsResult = "negative" | "positive" | "";
export const cleanResult = (v: string | null | undefined): CogginsResult => {
  const t = String(v ?? "").trim().toLowerCase();
  if (/^neg|negative|^-$|non-?reactive/.test(t)) return "negative";
  if (/^pos|positive|^\+$|reactive/.test(t)) return "positive";
  return "";
};

export type CogginsForm = { testDate: string; expiresOn: string; result: CogginsResult; lab: string; accessionNo: string; vetName: string; horseName: string };
/** Turns the AI's reading into the review form, with the expiry filled as 12 months after the test when none is printed. */
export function formFromReading(r: Partial<CogginsReading> | null): CogginsForm {
  const testDate = cleanDate(r?.test_date) ?? "";
  const printed = cleanDate(r?.expires_on);
  return {
    testDate, expiresOn: printed ?? (testDate ? cogginsExpiry(testDate) : ""), result: cleanResult(r?.result),
    lab: (r?.lab ?? "").trim(), accessionNo: (r?.accession_no ?? "").trim(), vetName: (r?.vet_name ?? "").trim(), horseName: (r?.horse_name ?? "").trim(),
  };
}

export type CheckedCoggins = { ok: true; testDate: string; expiresOn: string; result: CogginsResult } | { ok: false; message: string };
/** Checks what the member is about to save. */
export function checkCoggins(f: { testDate: string; expiresOn: string; result: string }, today: string): CheckedCoggins {
  const testDate = cleanDate(f.testDate);
  if (!testDate) return { ok: false, message: "Type the test date (the day the blood was drawn)." };
  if (testDate > today) return { ok: false, message: "The test date can't be in the future." };
  const expiresOn = cleanDate(f.expiresOn) ?? cogginsExpiry(testDate);
  if (expiresOn <= testDate) return { ok: false, message: "The good-until date has to be after the test date." };
  const result = cleanResult(f.result);
  return { ok: true, testDate, expiresOn, result };
}

/** Coggins state for a gate or a horse page: good, expiring soon, expired, or none on file. */
export type GateCoggins = { state: "ok" | "soon" | "expired" | "none"; words: string };
export function gateCoggins(c: { testedOn: string | null; expiresOn: string | null } | null | undefined, onDay: string, soonDays = 30): GateCoggins {
  if (!c?.testedOn) return { state: "none", words: "No Coggins on file" };
  const exp = c.expiresOn ?? cogginsExpiry(c.testedOn);
  const days = Math.round((Date.parse(`${exp}T00:00:00Z`) - Date.parse(`${onDay}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { state: "expired", words: `Coggins expired ${exp}` };
  if (days <= soonDays) return { state: "soon", words: `Coggins good until ${exp} (${days} day${days === 1 ? "" : "s"} left)` };
  return { state: "ok", words: `Coggins good until ${exp}` };
}
