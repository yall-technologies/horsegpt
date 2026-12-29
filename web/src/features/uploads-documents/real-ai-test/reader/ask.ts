import { z } from "zod";
import type { Field, Paper } from "./shape";

// Test copy only, never merged. Everything the AI is ever asked, for any kind of paper. The words for one kind come only from its description.
// The example date is made up and is on none of the test papers.

// The reply is tidied before it is checked, never after: a transform can't be written into the form the AI is shown.
const words = z.preprocess((v) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, 300) : ""), z.string());
/** A weak AI may write "true" or "yes" in quotes. Anything else counts as not answered, never as a no. */
const yesNo = z.preprocess((v) => (typeof v === "boolean" ? v : /^(true|yes)$/i.test(String(v)) ? true : /^(false|no)$/i.test(String(v)) ? false : undefined), z.boolean().optional());
const DateSeen = z.object({ label: words.describe("the words printed next to or above this date"), words: words.describe("the date, copied letter for letter") });
const dates = z.preprocess((v) => (Array.isArray(v) ? v.filter((d) => d && typeof d === "object").slice(0, 20) : []), z.array(DateSeen));
export type WholeSeen = { title: string; is_it?: boolean; dates?: { label: string; words: string }[]; [key: string]: unknown };

const COPY = `You copy words off a paper. You are a copier, not a judge: never work anything out, never guess, never fill in what is usual.
- Copy each letter and number exactly as printed, in the same order.
- Dates stay as printed. If the paper shows "Paid on 04/17/2031", the words are "04/17/2031", never "2031-04-17".
- If you can't read a letter or number, write ? in its place. If nothing is printed, write "".`;

const others = (p: Paper) => p.fields.filter((f) => f.type !== "date");
/** The first look: everything at once. */
export const wholeForm = (p: Paper) => z.object({
  title: words.describe("the biggest title on the paper, copied"), is_it: yesNo,
  ...(p.fields.some((f) => f.type === "date") ? { dates } : {}),
  ...Object.fromEntries(others(p).map((f) => [f.key, words.describe(`${f.ask}, copied; "" when nothing is printed`)])),
});
export const wholeTask = (p: Paper) => [COPY, "Do these in order:", `1. Copy the title. is_it is true only when this paper is itself ${p.name}. It is false for any other paper, also for one that only mentions it.`,
  ...(p.fields.some((f) => f.type === "date") ? ["2. Go down the paper from top to bottom and list EVERY date you see, each with the words printed beside it. Don't pick one and don't leave any out."] : []),
  ...others(p).map((f, i) => `${i + 3}. Copy ${f.ask}.`), "Look at the paper once more and compare every number and word you wrote with it."].join("\n");

export const Words = z.object({ words });
export const pieceTask = () => `${COPY}\nThis picture is one small piece of a paper, made larger. Copy everything printed in it, from left to right, all of it, not just the first word.`;
/** No printed label was found for this, so the AI looks for it on the whole paper. */
export const isItThereTask = (f: Field) => `${COPY}\nIs ${f.ask} printed on this paper? If it is, copy only that. If it isn't printed, write "". An empty answer is a good answer.`;

export const NONE = "none of these", LETTERS = "ABCDEFGH";
export const Pick = z.object({ letter: z.preprocess((v) => String(v ?? "").trim().charAt(0).toUpperCase(), z.string()) });
export const pickTask = (options: string[]) => `Look at the words in this picture. Which of these is printed in it, exactly, letter for letter? Compare them one letter and number at a time. If none is, choose the last one.\n${options.map((o, i) => `${LETTERS[i]}. ${o}`).join("\n")}\nGive only its letter.`;

/** What an unfamiliar label means, in the words the paper's description uses for its own dates. */
export const OTHER_DATES = ["the day the report was written, printed, sent or received", "a birthday", "the day of a visit, a trip or an event", "none of these, or not clear"];
export const meaningTask = (paper: Paper, label: string, options: string[]) => `On ${paper.name}, a date has this label printed beside it: "${label}". What day is that? Go by the words of the label only.\n${options.map((o, i) => `${LETTERS[i]}. ${o}`).join("\n")}\nIf two could be right, choose the one about not clear. Give only its letter.`;

export const Mark = z.object({ inside: z.preprocess((v) => String(v ?? "").trim().toLowerCase(), z.string()).describe(`"marked" or "empty"`) });
export const markTask = () => `This picture shows one small square box from a form. Look only at the inside of the box. If there is a cross, a tick or any other mark in it, write "marked". If the inside is blank, write "empty".`;
export const Side = z.object({ side: z.preprocess((v) => String(v ?? "").trim().toLowerCase(), z.string()).describe(`"left" or "right"`) });
export const sideTask = () => `This picture shows two small square boxes from a form, one on the left and one on the right. One is blank inside. The other has a cross, a tick or another mark inside. Which one has the mark? Write "left" or "right".`;
