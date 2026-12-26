import type { StoryItem } from "./story.ts";

const NEEDS_QUOTES = /[",\n\r]/;
const FORMULA = /^[=+\-@\t]/;
/** One cell for a spreadsheet. A leading = + - or @ gets a quote mark in front so it can't run as a formula. */
const cell = (typed: string | null): string => {
  const safe = FORMULA.test(typed ?? "") ? `'${typed}` : typed ?? "";
  return NEEDS_QUOTES.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** A horse's facts, then every dated line, as a file any spreadsheet opens. */
export function recordFile(facts: [string, string | null][], items: StoryItem[]): string {
  const lines = [["Fact", "Value"], ...facts.filter(([, v]) => v), [], ["Date", "Kind", "What", "Details"], ...items.map((i) => [i.day, i.label, i.title, i.note])];
  return `\uFEFF${lines.map((l) => l.map(cell).join(",")).join("\r\n")}\r\n`;
}
