// The one reader for a number someone types: a weight, a dose, feed, water, a distance. It never guesses.
// "1,250" and "1250,5" read the way they are meant. "1.250" can be 1,250 (much of the Spanish-speaking world) or 1.25 (US),
// so when both could be meant it says so and the screen asks again. Pure: browser, server and unit tests.
// Use it with a plain text box (inputMode="decimal"). A type="number" box hides what was typed: a Spanish browser turns 1,250 into 1.25.

/** What a box can hold, in the box's own unit. */
export type NumberRange = { min?: number; max?: number; whole?: boolean };
export type WhyNot = "empty" | "unclear" | "words" | "minus" | "low" | "high" | "whole";
export type NumberRead = { ok: true; value: number } | { ok: false; why: WhyNot };

/** What to tell the member. Fixed sentences, so Spanish can swap them whole (es-ui.json). */
export const WHY_WORDS: Record<WhyNot, string> = {
  empty: "Type a number here.",
  unclear: "We can't tell if that dot or comma means thousands or a decimal. Type thousands with no dot or comma, like 1250.",
  words: "Use numbers only, like 1250 or 15.5.",
  minus: "This can't be below zero.",
  low: "That looks too small. Check the number and the unit.",
  high: "That looks too big. Check the number and the unit.",
  whole: "Type a whole number, like 12.",
};

const no = (why: WhyNot): NumberRead => ({ ok: false, why });
const fits = (v: number, r: NumberRange) => v >= (r.min ?? -Infinity) && v <= (r.max ?? Infinity) && (!r.whole || Number.isInteger(v));
function inRange(value: number, r: NumberRange): NumberRead {
  if (!Number.isFinite(value) || value > (r.max ?? Infinity)) return no("high");
  if (value < (r.min ?? -Infinity)) return no("low");
  return r.whole && !Number.isInteger(value) ? no("whole") : { ok: true, value };
}

const GROUPED = /^\d{1,3}(?:([.,\s])\d{3})(?:\1\d{3})*$/;
/** Whole-number part with its thousands marks taken off, or null when the marks aren't every three digits. */
const ungroup = (s: string) => (/^\d+$/.test(s) ? s : GROUPED.test(s) ? s.replace(/[.,\s]/g, "") : null);

export function readNumber(text: string | null | undefined, range: NumberRange = {}): NumberRead {
  const s = String(text ?? "").trim();
  if (!s) return no("empty");
  if (/^[-\u2212\u2013]\s*[\d.,]/.test(s)) return no("minus");
  if (!/^[\d.,\s]+$/.test(s) || !/\d/.test(s)) return no("words");
  const marks = s.match(/[.,]/g) ?? [];
  if (marks.length === 0) { const whole = ungroup(s); return whole === null ? no("words") : inRange(Number(whole), range); }
  const last = Math.max(s.lastIndexOf("."), s.lastIndexOf(",")), before = s.slice(0, last), after = s.slice(last + 1);
  if (/\s/.test(after)) return no("words");
  // 1,250,000 or 1.250.000: the same mark twice can only be thousands.
  if (marks.length > 1 && marks.every((m) => m === marks[0])) { const whole = ungroup(s); return whole === null ? no("unclear") : inRange(Number(whole), range); }
  // 1250,5 or 1.250,5 or 1 250.5: the last mark is the decimal.
  const whole = before === "" ? "0" : ungroup(before);
  if (whole === null || (before.includes(s[last] ?? ""))) return no("unclear");
  const decimal = Number(`${whole}.${after || "0"}`);
  if (marks.length > 1 || /\s/.test(before) || after.length !== 3 || !/^[1-9]\d{0,2}$/.test(before)) return inRange(decimal, range);
  // One mark and exactly three digits after it. A comma is thousands and a dot is a decimal, but only when the other reading makes no sense in this box.
  const thousands = Number(before + after), comma = s[last] === ",";
  const [usual, other] = comma ? [thousands, decimal] : [decimal, thousands];
  return fits(usual, range) && !fits(other, range) ? { ok: true, value: usual } : no("unclear");
}

/** The number, or NaN when it is empty or can't be read. For a calculator that shows no answer until every number is clear. */
export function numberIn(text: string | null | undefined, range?: NumberRange): number {
  const r = readNumber(text, range);
  return r.ok ? r.value : NaN;
}
/** What to say under a box: "" while it is empty or fine. */
export function numberProblem(text: string | null | undefined, range?: NumberRange): string {
  const r = readNumber(text, range);
  return r.ok || r.why === "empty" ? "" : WHY_WORDS[r.why];
}

/** What boxes can hold. Weights in pounds, turned into the member's unit with rangeIn. Outside these it is a typing mistake, so ask again. */
export const HORSE_LB: NumberRange = { min: 30, max: 3500 };
export const TUBE_LB: NumberRange = { min: 100, max: 3000 };
export const TUBE_MARK_LB: NumberRange = { min: 10, max: 1500 };
export const RIG_LB: NumberRange = { min: 300, max: 100000 };
export const CARGO_LB: NumberRange = { min: 0, max: 50000 };
export const TANK_GAL: NumberRange = { min: 0, max: 1000 };
/** Pounds of one feed a day. */
export const FEED_DAY_LB: NumberRange = { min: 0, max: 200 };
/** An amount in any unit (pounds, scoops, grams, bales), so 1.250 could be either. */
export const ANY_AMOUNT: NumberRange = { min: 0, max: 100000 };
export const rangeIn = (r: NumberRange, change: (v: number) => number): NumberRange =>
  ({ ...r, ...(r.min == null ? {} : { min: change(r.min) }), ...(r.max == null ? {} : { max: change(r.max) }) });
