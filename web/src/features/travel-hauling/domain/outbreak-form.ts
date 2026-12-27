import { isState } from "../../../../lib/travel/states.ts";
import { dayOrNull, numberIn, text } from "./form.ts";

// The staff form for one outbreak order. Names match the database columns; the limits match its checks.
export const ORDER_WORDS_MAX = 400, ORDER_DAYS_MAX = 400, ORDER_LINE_MAX = 160, ORDER_URL_MAX = 400, DISEASE_MAX = 80;
const FROM_MAX = 300;
export type OrderValues = Record<string, string | number | boolean | string[] | null>;

/** "TX, NM and AZ" to a list of state codes, or null when one of them isn't a state. */
export function stateCodes(words: string): string[] | null {
  const codes = words.toUpperCase().split(/[^A-Z]+/).filter((w) => w && w !== "AND");
  return codes.length && codes.every(isState) ? [...new Set(codes)].sort() : null;
}

/** What to save, or the words that say what's missing. */
export function readOrder(f: FormData): OrderValues | string {
  const from = stateCodes(text(f, "from_states", FROM_MAX)), days = numberIn(f, "certificate_days", 1, ORDER_DAYS_MAX), ends = text(f, "ends_on");
  const line = { disease: text(f, "disease", DISEASE_MAX), words: text(f, "words", ORDER_WORDS_MAX), source_name: text(f, "source_name", ORDER_LINE_MAX), source_url: text(f, "source_url", ORDER_URL_MAX) };
  if (!from) return "Write the states it covers as two-letter codes, like AZ, NM, TX.";
  if (days === "bad") return `Days is a whole number up to ${ORDER_DAYS_MAX}.`;
  if (!line.disease || !line.words || !line.source_name) return "Fill in the disease, the rule and the name of the official page.";
  if (!/^https:\/\/\S+$/.test(line.source_url)) return "The page address starts with https://";
  if (ends && !dayOrNull(f, "ends_on")) return "Pick a real day for when the order ends, or leave it empty.";
  return { ...line, from_states: from, certificate_days: days, zone_words: text(f, "zone_words", ORDER_WORDS_MAX) || null, ends_on: ends || null, next_door: f.get("next_door") === "on", active: f.get("active") === "on" };
}
