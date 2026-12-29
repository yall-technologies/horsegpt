import { cleanDate } from "../../domain/coggins-scan";
import type { Field } from "./shape";

// Test copy only, never merged. Pure: turns printed words into a value. The code does this, never the AI.
export const flat = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const letters = (v: string) => flat(v).replace(/[^a-z0-9+]/g, "");
const MONTHS: Record<string, number> = { jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, oct: 10, nov: 11, dec: 12, dic: 12 };
const NAME = "([a-z]{3,10})\\.?";
const NUM = /\b\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})\b|\b\d{4}-\d{2}-\d{2}\b/.source;
const NAMED = `\\b${NAME} \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b|\\b\\d{1,2}(?: de)? ${NAME}(?: de)?,? \\d{4}\\b`;
export const ANY_DATE = new RegExp(`${NUM}|${NAMED}`, "gi");
const iso = (y: number, m: number, d: number) => cleanDate(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);

/** A printed date as YYYY-MM-DD. Null when it can't be sure. */
export function dateOf(v: string): string | null {
  const t = v.trim().toLowerCase();
  const n = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t);
  if (n) return Number(n[1]) > 12 ? iso(n[3]!.length === 2 ? 2000 + Number(n[3]) : Number(n[3]), Number(n[2]), Number(n[1])) : cleanDate(t);
  const a = new RegExp(`^${NAME} (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})$`).exec(t), b = new RegExp(`^(\\d{1,2})(?: de)? ${NAME}(?: de)?,? (\\d{4})$`).exec(t);
  if (a) { const m = MONTHS[a[1]!.slice(0, 3)]; return m ? iso(Number(a[3]), m, Number(a[2])) : null; }
  if (b) { const m = MONTHS[b[2]!.slice(0, 3)]; return m ? iso(Number(b[3]), m, Number(b[1])) : null; }
  return cleanDate(t);
}
export const NUMBER = /(?:[$€£]\s?)?\d[\d,]*(?:\.\d+)?/g;
const numberOf = (v: string) => { const t = v.replace(/[$€£,\s]/g, ""); return /^\d+(\.\d+)?$/.test(t) ? String(Number(t)) : null; };

/** Which of the choices the words name. */
export const named = (f: Field, words: string) => (f.choices ?? []).filter((c) => c.word.test(flat(words))).map((c) => c.value);
const meaning = (f: Field, words: string) => { if (f.means) return f.means(words); const n = named(f, words); return n.length === 1 ? n[0]! : ""; };

/** The value of printed words; null when they are no such value. Two readings are the same only when this is the same. "" is an empty box. */
export function valueOf(f: Field, words: string): string | null {
  if (f.type === "date") return dateOf(words);
  if (f.type === "number") return numberOf(words);
  if (!letters(words)) return /[+]/.test(words) ? "+" : "";
  return f.type === "choice" ? meaning(f, words) || `open:${letters(words)}` : letters(words);
}
export const settled = (v: string) => v !== "" && !v.startsWith("open:");

/** What the AI copied, with a label it may have copied along taken off: does it say what is printed? "other" is a different value, "part" is some of it, "unclear" says nothing. */
export function compare(f: Field, copied: string, printed: string): "same" | "other" | "part" | "unclear" {
  const want = valueOf(f, printed);
  if (f.type === "date" || f.type === "number") {
    const seen = [...new Set([...copied.matchAll(f.type === "date" ? ANY_DATE : NUMBER)].map((m) => valueOf(f, m[0])).filter((v): v is string => v !== null))];
    // Weak AIs often stop halfway through a number. That is no other value, but no proof either.
    const digits = (v: string) => v.replace(/\D/g, ""), some = digits(copied);
    return seen.length === 1 && seen[0] === want ? "same" : some && digits(printed).includes(some) ? "part" : seen.length === 1 ? "other" : "unclear";
  }
  const a = letters(copied), p = letters(printed);
  if (!a || !p) return a === p ? "same" : a ? "other" : "unclear";
  if (a === p) return "same";
  const at = a.indexOf(p), rest = at < 0 ? "" : flat(copied).replace(/[^a-z0-9+]+/g, " ");
  // The whole value with only its label before it. Anything after it could change what it means.
  if (at > 0 && at + p.length === a.length && f.label.test(rest)) return "same";
  // The value is there, behind a label that was copied badly: no other value, but no proof either.
  if (f.type === "text") return p.includes(a) ? "part" : a.endsWith(p) ? "unclear" : "other";
  const said = meaning(f, copied), real = want && settled(want) ? want : "";
  // A shorter copy will do for a result that isn't good news. For any other, every word counts.
  if (said === real && a.length >= 3 && p.includes(a) && real !== f.notWhile?.value) return "same";
  return said && said !== real ? "other" : "unclear";
}
