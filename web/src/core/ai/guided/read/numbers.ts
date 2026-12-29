// Numbers with their units. Money is in dollars. Hours come back as minutes, and years as months.
import { fold, taken, tokens, type Span, type Token } from "../words.ts";
import { isNumberWord, numberRun } from "./number-run.ts";

export type Unit = "money" | "minutes" | "pounds" | "degrees" | "days" | "weeks" | "months" | "runs" | "hands" | null;
/** A null unit means none of the listed ones: `raw` still holds other unit words such as "ml". */
export type NumberFound = Span & { value: number; unit: Unit; raw: string };

const HOUR = 60, YEAR = 12, THOUSAND = 1000, CENTS = 100;
const HALF_WORDS = 3; // "and a half"
type Scaled = { unit: Unit; times: number };
const units = (names: string, unit: Unit, times = 1): [string, Scaled][] => names.split(" ").map((n) => [n, { unit, times }]);
const UNITS = new Map<string, Scaled>([
  ...units("dollar dollars buck bucks usd", "money"), ...units("grand", "money", THOUSAND),
  ...units("minute minutes min mins", "minutes"), ...units("hour hours hr hrs", "minutes", HOUR),
  ...units("pound pounds lb lbs", "pounds"), ...units("degree degrees", "degrees"),
  ...units("day days", "days"), ...units("week weeks wk wks", "weeks"),
  ...units("month months mo mos", "months"), ...units("year years yr yrs", "months", YEAR),
  ...units("run runs", "runs"), ...units("hand hands hh", "hands"),
  ...units("ml cc mg g gram grams kg kilo kilos oz ounces scoops scoop bales bags tubes miles mile feet ft inches times x percent seconds sec secs cents", null),
]);
const DURATION_LEAD = new Set("for in after about over under another rode walked took lasted within".split(" "));
const JOINS = new Set(["-", "to", "or", "and"]);

type Read = { value: number; end: number; from: number; to: number };

/** The number that starts at word `i`, in digits or words, with any "and a half". */
function valueAt(low: string, all: Token[], i: number): Read | "skip" | null {
  const token = all[i]!, half = (k: number) => all[k]?.w === "and" && all[k + 1]?.w === "a" && all[k + 2]?.w === "half";
  let value: number, end = i + 1, from = token.from;
  if (/^\d/.test(token.w)) {
    // Ordinals, clock times, and digits that belong to a word ("B12") are not amounts.
    if (/^(?:st|nd|rd|th|am|pm)\b|^ [ap]\.?m\b/.test(low.slice(token.to)) || /\p{L}$/u.test(low.slice(0, token.from))) return "skip";
    if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(token.w)) {
      const part = /^(\d)\/([2348])$/.exec(token.w);
      if (!part || Number(part[1]) >= Number(part[2])) return "skip";
      value = Number(part[1]) / Number(part[2]);
    } else value = Number(token.w.replaceAll(",", ""));
    if (low[from - 1] === "." && !/\d/.test(low[from - 2] ?? "")) { value = Number(`0.${token.w}`); from -= 1; }
    const next = all[end]?.w, part = next ? /^(\d)\/(\d)$/.exec(next) : null;
    if (part && Number(part[1]) < Number(part[2])) { value += Number(part[1]) / Number(part[2]); end += 1; }
    else if (/^ ?½/.test(low.slice(token.to))) return { value: value + 1 / 2, end, from, to: low.indexOf("½", token.to) + 1 };
  } else {
    const run = numberRun(all, i);
    if (!run.count) return null;
    end = i + run.count;
    if (run.value === null) return { value: NaN, end, from, to: all[end - 1]!.to };
    value = run.value;
  }
  if (half(end)) { value += 1 / 2; end += HALF_WORDS; }
  return { value, end, from, to: all[end - 1]!.to };
}

/** "half an hour", "an hour and a half", "for a week", "a dollar". "A day" in "twice a day" is not a number. */
function worded(all: Token[], i: number): { value: number; unit: Unit; end: number } | null {
  const word = (k: number) => all[k]?.w ?? "";
  const halfFirst = word(i) === "half" ? (word(i + 1) === "an" || word(i + 1) === "a" ? 2 : 0) : word(i) === "a" && word(i + 1) === "half" ? 2 : 0;
  if (halfFirst) {
    const unit = UNITS.get(word(i + halfFirst));
    return unit?.unit ? { value: unit.times / 2, unit: unit.unit, end: i + halfFirst + 1 } : null;
  }
  if (word(i) !== "a" && word(i) !== "an") return null;
  const unit = UNITS.get(word(i + 1));
  if (!unit?.unit || word(i + 1) === "buck") return null;
  const half = word(i + 2) === "and" && word(i + HALF_WORDS) === "a" && word(i + HALF_WORDS + 1) === "half";
  const said = half || word(i + 2) === "ago" || word(i + 2) === "from" || DURATION_LEAD.has(word(i - 1)) || word(i + 1) === "dollar";
  return said ? { value: unit.times * (half ? 1 + 1 / 2 : 1), unit: unit.unit, end: i + (half ? HALF_WORDS + 2 : 2) } : null;
}

export function numbersIn(message: string, skip: readonly Span[] = []): NumberFound[] {
  const low = fold(message), all = tokens(message), found: NumberFound[] = [];
  const add = (value: number, unit: Unit, from: number, to: number) => {
    if (!taken({ from, to }, skip)) found.push({ value, unit, raw: message.slice(from, to), from, to });
  };
  for (let i = 0; i < all.length; i++) {
    const token = all[i]!;
    const spelled = worded(all, i);
    if (spelled) { add(spelled.value, spelled.unit, token.from, all[spelled.end - 1]!.to); i = spelled.end - 1; continue; }
    if (!/^\d/.test(token.w) && !isNumberWord(token.w) && !((token.w === "a" || token.w === "an") && isNumberWord(all[i + 1]?.w ?? ""))) continue;
    const read = valueAt(low, all, i);
    if (read === null || read === "skip") continue;
    const start = i;
    i = read.end - 1;
    if (Number.isNaN(read.value)) continue;
    let { value, from, to } = read;
    const lead = /(?:(?<=^|[\s(])-)?\$ ?$|(?<=^|[\s(])-$/.exec(low.slice(0, from));
    if (lead) { from = lead.index; if (lead[0].startsWith("-")) value = -value; }
    let unit: Unit = lead?.[0].includes("$") ? "money" : null;
    const tail = /^(?:k\b| ?° ?[fc]?\b|°|(?<=\d\.\d ?)f\b| ?%)/.exec(low.slice(to));
    if (tail) {
      if (tail[0] === "k") value *= THOUSAND;
      else if (!tail[0].includes("%")) unit = "degrees";
      to += tail[0].length;
    }
    // The unit word right after, or for a range the one after the second number.
    let next = read.end;
    const word = all[next]?.w ?? "", named = UNITS.get(word);
    if (named) {
      if (unit === "money" && named.unit !== "money") { add(value, unit, from, to); continue; }
      value = word === "cents" ? value / CENTS : value * named.times;
      unit = word === "cents" ? "money" : named.unit;
      to = all[next]!.to;
      if (all[next + 1]?.w === "and" && all[next + 2]?.w === "a" && all[next + HALF_WORDS]?.w === "half") {
        value += named.times / 2;
        to = all[next + HALF_WORDS]!.to;
        next += HALF_WORDS;
      }
      i = next;
    } else if (!unit) {
      const joined = JOINS.has(word) ? next + 1 : all[next]?.glued ? next : 0;
      const other = joined && all[joined] ? valueAt(low, all, joined) : null;
      const shared = other && other !== "skip" ? UNITS.get(all[other.end]?.w ?? "") : undefined;
      if (shared?.unit) { unit = shared.unit; value *= shared.times; }
    }
    // A lone "one" is usually "one of them", not a count.
    if (!unit && token.w === "one" && read.end === start + 1) continue;
    add(value, unit, from, to);
  }
  return found;
}
