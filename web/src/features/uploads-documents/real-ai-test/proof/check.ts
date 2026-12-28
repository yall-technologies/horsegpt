import { cleanDate, cleanResult, type CogginsResult } from "../../domain/coggins-scan";
import type { Field, Seen } from "./instructions";

// Test copy only, never merged. Pure: checks the words the AI copied against the words a plain text reader (no AI) finds on the same paper.
export type Line = { text: string; parts?: { text: string; x0: number; x1: number }[]; box?: { x0: number; y0: number; x1: number; y1: number } };
/** One pass of the plain text reader over the whole paper. */
export type Printed = Line[];

const MONTHS: Record<string, number> = { jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, oct: 10, nov: 11, dec: 12, dic: 12 };
const NAME = "([a-z]{3,10})\\.?";
const NUM = /\b\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})\b|\b\d{4}-\d{2}-\d{2}\b/.source;
const NAMED = `\\b${NAME} \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b|\\b\\d{1,2}(?: de)? ${NAME}(?: de)?,? \\d{4}\\b`;
const ANY_DATE = new RegExp(`${NUM}|${NAMED}`, "gi");
const iso = (y: number, m: number, d: number) => cleanDate(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);

/** A printed date as YYYY-MM-DD. The code does this, never the AI. Null when it can't be sure. */
export function dateOf(v: string): string | null {
  const t = v.trim().toLowerCase();
  const n = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t);
  if (n) return Number(n[1]) > 12 ? iso(n[3]!.length === 2 ? 2000 + Number(n[3]) : Number(n[3]), Number(n[2]), Number(n[1])) : cleanDate(t);
  const a = new RegExp(`^${NAME} (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})$`).exec(t), b = new RegExp(`^(\\d{1,2})(?: de)? ${NAME}(?: de)?,? (\\d{4})$`).exec(t);
  if (a) { const m = MONTHS[a[1]!.slice(0, 3)]; return m ? iso(Number(a[3]), m, Number(a[2])) : null; }
  if (b) { const m = MONTHS[b[2]!.slice(0, 3)]; return m ? iso(Number(b[3]), m, Number(b[1])) : null; }
  return cleanDate(t);
}

type DateKind = "test" | "end" | "other" | "unknown";
const flat = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function labelKind(label: string): DateKind {
  const t = flat(label);
  if (/expir|valid|good (until|thru|through)|vence|vigen/.test(t)) return "end";
  if (/report|receiv|issue|print|birth|foal|\bdob\b|previous|prior|\blast\b|informe|recib|recep|emisi|nacim|anterior|complet|finish/.test(t)) return "other";
  if (/drawn|draw\b|collect|\bbled\b|blood|sampl|muestra|toma|extrac/.test(t)) return "test";
  return "unknown";
}

type Part = { text: string; x0: number; x1: number };
const HAS_DATE = new RegExp(ANY_DATE.source, "i");
/** The part of the next line up (-1) or down (1) that stands right against this one, as in a form with small labels over the values. */
function touching(page: Printed, i: number, part: Part, way: -1 | 1): string {
  const here = page[i]?.box, next = page[i + way], there = next?.box;
  if (!here || !there) return "";
  const gap = way < 0 ? here.y0 - there.y1 : there.y0 - here.y1;
  if (gap > Math.min(here.y1 - here.y0, there.y1 - there.y0)) return "";
  return next.parts?.find((p) => p.x0 < part.x1 && p.x1 > part.x0)?.text ?? "";
}

/** Every date on a pass, with what the words beside it (or right on top of it) call it. */
export function printedDates(page: Printed): { day: string; kind: DateKind; words: string }[] {
  return page.flatMap((line, i) => (line.parts ?? [{ text: line.text, x0: 0, x1: 0 }]).flatMap((part, at, parts) => [...part.text.matchAll(ANY_DATE)].flatMap((m, nth, all) => {
    const day = dateOf(m[0]);
    if (!day) return [];
    const own = part.text.slice(nth ? all[nth - 1]!.index + all[nth - 1]![0].length : 0, m.index), beside = parts[at - 1]?.text ?? "";
    const label = /[a-z]{3}/i.test(own) ? own : beside && !HAS_DATE.test(beside) ? beside : line.parts ? touching(page, i, part, -1) : page[i - 1]?.text ?? "";
    return [{ day, kind: labelKind(label), words: m[0] }];
  })));
}

const RESULT_LABEL = /\b(?:test |lab(?:oratory)? )?(?:results?|resultados?|interpretation|interpretacion|findings?|outcome)\b(?: of test| de la prueba)?\s*[:|]?\s*/i;
const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** The words in the result box on a pass; null when no result box is found. */
export function printedResult(page: Printed): string | null {
  for (const [i, line] of page.entries()) for (const [at, part] of (line.parts ?? [{ text: line.text, x0: 0, x1: 0 }]).entries()) {
    const t = plain(part.text), m = RESULT_LABEL.exec(t);
    if (!m || m.index > 0) continue;
    const beside = [t.slice(m[0].length), ...(line.parts ?? []).slice(at + 1).map((p) => plain(p.text))].join(" ").trim();
    return beside || plain(touching(page, i, part, 1)).trim();
  }
  return null;
}
const letters = (v: string) => flat(v).replace(/[^a-z0-9+]/g, "");
const NAMES_IT = /coggins|\beia\b|infectious an(a)?emia|anemia infecciosa/i;
const OTHER_PAPER = /veterinary inspection|health certificate|vaccinat|vacunaci|inspeccion veterinaria|certificado (?:de salud|zoosanitario)/;
const TITLE_WORDS = /coggins|\beia\b|equine|equina|infectious|infecciosa|an(?:a)?emia|laboratory|laboratorio|\blab\b|\btest(?:ing)?\b|report|reporte|informe|certificate|certificado|official|oficial|\bform\b|prueba|\b(?:de|la|for|of|vs)\b/g;
/** The paper is named after the test, not just mentioning it: nothing much else stands on that line. */
const titled = (page: Printed) => page.some((l) => NAMES_IT.test(l.text) && !HAS_DATE.test(l.text) && flat(l.text).replace(TITLE_WORDS, "").replace(/[^a-z]/g, "").length <= 10);
/** Enough was read off the paper to say what is NOT on it. */
const readable = (page: Printed) => page.reduce((n, l) => n + l.text.replace(/[^\p{L}]/gu, "").length, 0) >= 60;

export type Proven = { kind?: boolean; testDate?: string; end?: string | null; result?: { words: string; means: CogginsResult } };

/** What one AI reading proves. `blanks`: how many readings so far said the result box is empty; `noes`: how many said it isn't a Coggins. */
export function proves(seen: Seen, passes: Printed[], missing: Field[], blanks: number, noes: number): Proven {
  const out: Proven = {}, most = (yes: number, no: number) => yes > 0 && yes > no;
  if (missing.includes("kind") && seen.is_coggins !== undefined) {
    // A yes needs the test's name as the title, on no other kind of paper. A no is said twice, never against such a title, and never about a paper that couldn't be read.
    const named = passes.some(titled), other = passes.some((p) => p.some((l) => OTHER_PAPER.test(flat(l.text))));
    if (seen.is_coggins ? named && !other : !named && noes >= 2 && passes.some(readable)) out.kind = seen.is_coggins;
  }
  if (missing.includes("dates") && seen.dates) {
    const said = (k: DateKind) => [...new Set(seen.dates!.filter((d) => labelKind(d.label) === k).map((d) => dateOf(d.words)))];
    const tests = said("test"), ends = said("end"), day = tests[0], end = ends[0] ?? null;
    const page = passes.map(printedDates), on = (k: DateKind) => page.map((p) => [...new Set(p.filter((d) => d.kind === k).map((d) => d.day))]);
    const drawn = on("test").filter((d) => d.length), until = on("end");
    if (tests.length === 1 && day && most(drawn.filter((d) => d.length === 1 && d[0] === day).length, drawn.filter((d) => d.length !== 1 || d[0] !== day).length)
      && ends.length <= 1 && until.every((d) => !d.length || (d.length === 1 && d[0] === end)) && (!end || until.some((d) => d[0] === end))) { out.testDate = day; out.end = end; }
  }
  if (missing.includes("result") && seen.result_words !== undefined) {
    const boxes = passes.map(printedResult).filter((b): b is string => b !== null), said = letters(seen.result_words), means = cleanResult(seen.result_words);
    const same = boxes.filter((b) => letters(b) === said && cleanResult(b) === means);
    const saysPositive = passes.some((p) => p.some((l) => cleanResult(l.text) === "positive"));
    if (most(same.length, boxes.length - same.length) && (said || blanks >= 2) && !(means === "negative" && saysPositive)) out.result = { words: seen.result_words, means };
  }
  return out;
}
