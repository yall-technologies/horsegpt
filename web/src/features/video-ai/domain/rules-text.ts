import { isAudience, type MarkPart, type VideoRules } from "./run-types.ts";

// Where the parts of a day written 2026-12-26 are.
const YEAR_LENGTH = 4, MONTH_AT = 5, DAY_LENGTH = 10;
// Admin writes lists as one line of text. These turn that text into lists. Pure, unit-tested.
const SPEED_MAX = 4;
export const words = (text: string) => text.split(";").map((s) => s.trim()).filter(Boolean);
export const speeds = (text: string) => {
  const list = text.split(",").map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0 && n <= SPEED_MAX);
  return list.includes(1) ? list : [...list, 1].sort((a, b) => a - b);
};
const PARTS: readonly MarkPart[] = ["nose", "leg", "hip"];
const SPOT = /^(start|finish|b[1-9](_in|_out)?)$/;
export function points(text: string): VideoRules["points"] {
  return words(text).flatMap((group) => {
    const [part, list = ""] = group.split(":").map((s) => s.trim());
    const known = PARTS.find((p) => p === part);
    const spots = list.split(",").map((s) => s.trim()).filter((s) => SPOT.test(s));
    return known && spots.length ? [{ part: known, spots }] : [];
  });
}
/** One licensed song per line: "Name | https address". Anything that isn't https is left out. */
export function songs(text: string): VideoRules["music"] {
  return text.split("\n").flatMap((line) => {
    const [name, url] = line.split("|").map((s) => s.trim());
    return name && url?.startsWith("https://") ? [{ name, url }] : [];
  });
}
export const audienceOf = (text: string) => (isAudience(text) ? text : "only_me");

/** The season a day belongs to. Ends "12-15" means Dec 16 to the next Dec 15; the season has the year it ends in. */
export function seasonOf(day: string, ends: string): { year: number; from: string; to: string } {
  const end = /^\d{2}-\d{2}$/.test(ends) ? ends : "12-31";
  const y = Number(day.slice(0, YEAR_LENGTH));
  const year = day.slice(MONTH_AT) > end ? y + 1 : y;
  const next = new Date(`${year - 1}-${end}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { year, from: next.toISOString().slice(0, DAY_LENGTH), to: `${year}-${end}` };
}
