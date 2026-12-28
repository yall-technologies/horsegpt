import "server-only";
import { drawnOn } from "./pdf-drawn";
import { withLeftOut } from "./pdf-left-out";
import { allShown } from "./pdf-shown";
import { pdfText, type PdfText } from "./pdf-text";
import { typedIn } from "./pdf-typed-in";
import { getDocumentProxy } from "unpdf";
import { letters } from "../domain/pdf-words-shared";

// pdf.js can hang on a damaged or empty PDF: one limit for the whole read. Past it, only a quick
// read that is sure of itself is used, never the pages read so far. The timer is always cleared and pdf.js is always closed.
const READ_LIMIT_MS = 8_000;

// `incomplete`: the file has words that couldn't be read for sure, or more than `maxChars` of them. The text is
// then empty, never a part of the paper.
// `ticked`: the form has ticked boxes. The text has every printed and typed word, but can't say which box is ticked,
// so nobody may take an answer from it that hangs on a tick.
export type PdfWords = { text: string; pages: number; incomplete?: true; ticked?: true };

type FullRead = { text: string; pages: number; ticked: boolean };

/** Reads every page with pdf.js. Null: not all of it could be read, or it isn't everything the file holds. */
async function readPages(bytes: Uint8Array, quick: PdfText, maxChars: number, stopAtErrors: boolean, deadline: Promise<never>): Promise<FullRead | null> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    // fontExtraProperties: each drawn letter keeps its code from the file, to check it off against the quick read.
    pdf = await Promise.race([getDocumentProxy(new Uint8Array(bytes), { stopAtErrors, fontExtraProperties: true }), deadline]);
    const parts: string[] = [];
    const codes: string[] = [];
    const typed: string[] = [];
    let ticked = quick.ticked;
    let size = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await Promise.race([pdf.getPage(i), deadline]);
      const content = await Promise.race([page.getTextContent(), deadline]);
      const drawn = await Promise.race([drawnOn(page), deadline]);
      const added = await Promise.race([typedIn(page, drawn.notes), deadline]);
      if (drawn.noFont) return null;
      const printed = content.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join("");
      parts.push([withLeftOut(printed, drawn.printed), ...added.words].join("\n").replace(/[ \t]+/g, " "));
      codes.push(...drawn.codes);
      typed.push(...added.words);
      ticked ||= added.ticked;
      size += parts.at(-1)!.length;
      if (size > maxChars) return null;
    }
    const all = quick.shown ? allShown(quick.shown, codes, typed) : quick.pages <= pdf.numPages;
    return all ? { text: parts.join("\n").trim(), pages: pdf.numPages, ticked } : null;
  } finally {
    // unpdf's type leaves out destroy(); call it when the object has it.
    void (pdf as unknown as { destroy?: () => Promise<void> } | undefined)?.destroy?.().catch(() => {});
  }
}

export async function pdfWords(bytes: Uint8Array, opts: { maxChars?: number; enough?: number } = {}): Promise<PdfWords> {
  const { maxChars = 60_000, enough = 300 } = opts;
  const quick = pdfText(bytes, maxChars);
  const unread: PdfWords = { text: "", pages: quick.pages, incomplete: true };
  if (quick.trust === "broken") return unread;
  const tick = (ticked: boolean) => (ticked ? { ticked: true as const } : {});
  const own: PdfWords | null = quick.trust === "whole" ? { text: quick.text, pages: quick.pages, ...tick(quick.ticked) } : null;
  if (own && letters(own.text) >= enough) return own;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("pdf read timed out")), READ_LIMIT_MS); });
  deadline.catch(() => {});
  let full: FullRead | null = null;
  try {
    // Told to stop at faults, pdf.js still drops some lines without a word; told to pass over them, it reads the most.
    // So it passes over them, and what it misses shows against the quick read. When the quick read couldn't see every
    // word (a locked file, rare packing), the file must first get through a read that stops at faults.
    const seenAll = quick.shown && !quick.unopened;
    if (seenAll || await readPages(bytes, quick, maxChars, true, deadline)) full = await readPages(bytes, quick, maxChars, false, deadline);
  } catch {
    // Timed out or unreadable.
  } finally {
    clearTimeout(timer);
  }
  if (own && (!full || letters(full.text) <= letters(own.text))) return own;
  // Words are in the file (the quick read saw signs of them) but none came out.
  if (!full || (!full.text && !own) || full.text.length > maxChars) return unread;
  return { text: full.text, pages: full.pages, ...tick(full.ticked) };
}
