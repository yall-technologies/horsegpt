import { searchTerms } from "./fact-terms.ts";

const INTRO = 400; // the start of a page says what it is
const STEP = 100;
const LEAD = 200;
const GAP = "\n…\n";

const ROWS_MIN = 3;
const ROW = /^\s*(?:\||\d{1,3}(?:[.):]|st\b|nd\b|rd\b|th\b|\s))|\$\s?\d/;

/** Where the longest results table starts, its heading line included, or -1. Three or more ranked, ruled or money lines in a row. */
function tableAt(text: string): number {
  let at = 0, before = 0, run = 0, runAt = 0, most = ROWS_MIN - 1, found = -1;
  for (const line of text.split("\n")) {
    if (ROW.test(line)) {
      if (!run) runAt = before;
      run += 1;
      if (run > most) { most = run; found = runAt; }
    } else if (line.trim()) { run = 0; before = at; }
    at += line.length + 1;
  }
  return found;
}

/** The part of a web page the AI reads: its start, and the one stretch that holds the most of the searched words.
 *  One stretch in one piece, so a table or a list of winners isn't cut into loose lines.
 *  Nothing to search with ("who was the winner?"), or no word on the page: no guess, the start and the results table are kept. */
export function pagePart(text: string, search: string, max: number): string {
  if (text.length <= max) return text;
  const words = searchTerms(search), low = text.toLowerCase();
  const size = Math.max(0, max - INTRO - GAP.length);
  let best = 0, at = 0, end = 0;
  for (let i = INTRO; i < text.length; i += STEP) {
    const part = low.slice(i, i + size);
    const found = words.filter((w) => part.includes(w)).length;
    if (found > best) { best = found; at = end = i; }
    else if (found === best && end === i - STEP) end = i; // still the same stretch
  }
  if (!best) at = end = tableAt(text);
  if (at < 0) return text.slice(0, max);
  // A heading comes before its table, so the words sit near the top of the part and what follows them is kept.
  const start = Math.min(best ? Math.max(at, end - LEAD) : at, text.length - size);
  if (start <= INTRO) return text.slice(0, max);
  return text.slice(0, INTRO) + GAP + text.slice(start, start + size);
}
