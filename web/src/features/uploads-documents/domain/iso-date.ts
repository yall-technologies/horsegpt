import { ISO_DATE_CHARS } from "../../../core/config/units.ts";

/** Two-digit years above this are 19xx, the rest 20xx. */
const TWO_DIGIT_YEAR_PIVOT = 50;


// "12/07/15" or "2019-04-07" -> ISO date. Two-digit years are 19xx above 50.
export function isoDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return iso[0];
  const [us, mo = "", d = "", yy = ""] = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s.trim()) ?? [];
  if (us) {
    const y = yy.length === 2 ? (Number(yy) > TWO_DIGIT_YEAR_PIVOT ? `19${yy}` : `20${yy}`) : yy;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, ISO_DATE_CHARS);
}
