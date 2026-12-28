import { z } from "zod";
import { cleanResult } from "../../domain/coggins-scan";
import { dateOf, labelKind, printedDates, printedResult, type Printed } from "./check";
import type { Field, Seen } from "./instructions";

// Test copy only, never merged. For an AI that can't copy well: the plain text reader's words stand in a list with wrong ones, and the AI says which is on the paper.
// It counts only when the text reader found the same words every time, and the AI picks them twice from two differently ordered lists.
export type Question = { field: Field; about: string; words: string; options: string[] };
const NONE = "none of these", LETTERS = "ABCDEF";
const one = <T>(v: T[]): T | null => (new Set(v).size === 1 ? v[0]! : null);
const bump = (v: string, at: RegExp, by: number) => v.replace(at, (d) => String((Number(d) + by) % 10));

/** What the text reader found, when every pass that found it says the same. Photos need two passes, a PDF's own words one. */
export function questionsFor(missing: Field[], passes: Printed[], looks: (Seen | null)[]): Question[] | null {
  const need = passes.length > 1 ? 2 : 1, out: Question[] = [];
  if (missing.includes("kind")) return null;
  if (missing.includes("dates")) for (const kind of ["test", "end"] as const) {
    const found = passes.map((p) => printedDates(p).filter((d) => d.kind === kind)).filter((d) => d.length), day = one(found.flatMap((f) => f.map((d) => d.day)));
    if (!found.length && kind === "end") continue;
    if (!day || found.length < need) return null;
    const words = found[0]![0]!.words, said = looks.flatMap((l) => l?.dates ?? []).filter((d) => labelKind(d.label) === kind && dateOf(d.words) !== day && dateOf(d.words)).map((d) => d.words);
    const wrong = [...said.slice(-1), bump(words, /\d(?=\D*$)/, 4), bump(words, /\d(?=\D)/, 3)].filter((w) => dateOf(w) !== day);
    out.push({ field: "dates", about: kind === "test" ? "the date the blood was drawn" : "the date it expires or is valid until", words, options: [...new Set([words, ...wrong])].slice(0, 4) });
  }
  if (missing.includes("result")) {
    const boxes = passes.map(printedResult).filter((b): b is string => b !== null), words = one(boxes.map((b) => b.toLowerCase())) === null ? "" : boxes[0]!;
    // Both words in one box means tick boxes: words alone can't tell which one is ticked.
    if (!words || boxes.length < need || (/neg/i.test(words) && /pos/i.test(words)) || (cleanResult(words) === "negative" && passes.some((p) => p.some((l) => cleanResult(l.text) === "positive")))) return null;
    const other = ["Negative", "Positive", "Pending"].filter((w) => w.toLowerCase().slice(0, 3) !== words.toLowerCase().slice(0, 3));
    out.push({ field: "result", about: "the result in the result box", words, options: [words, ...other] });
  }
  return out.length ? out : null;
}

/** The same choices in another order each turn; the right one never stands at the same letter twice running. */
export const ordered = (q: Question, turn: number) => { const k = (turn * 1 + q.words.length) % q.options.length; return [...q.options.slice(k), ...q.options.slice(0, k), NONE]; };
export const PickForm = (n: number) => z.object({ picks: z.preprocess((v) => (Array.isArray(v) ? v.map((x) => String(x).trim().charAt(0).toUpperCase()) : []), z.array(z.string()).describe(`${n} letters, one for each question, in order`)) });
export const pickTask = (qs: Question[], turn: number) => ["Look at this horse paper, or part of one. For each question, find the place on the paper first. Then compare the choices with it, one letter and number at a time, and give the letter of the one that is printed there exactly. If none is, choose the last one. Don't guess.",
  ...qs.map((q, i) => `Question ${i + 1}: which one is ${q.about}?\n${ordered(q, turn).map((o, n) => `${LETTERS[n]}. ${o}`).join("\n")}`)].join("\n");
export const pickedRight = (qs: Question[], turn: number, picks: string[]) => qs.every((q, i) => ordered(q, turn)[LETTERS.indexOf(picks[i] || "?")] === q.words);
