import "server-only";
import { pdfText } from "./pdf-text";
import { typedIn } from "./pdf-typed-in";
import { getDocumentProxy } from "unpdf";
import { letters } from "../domain/pdf-words-shared";

// pdf.js can hang on a damaged or empty PDF: one limit for the whole read. Past it, only a quick
// read that is sure of itself is used, never the pages read so far. The timer is always cleared and pdf.js is always closed.
const READ_LIMIT_MS = 8_000;

// `incomplete`: the file has words that couldn't be read for sure, or more than `maxChars` of them. The text is
// then empty, never a part of the paper.
export type PdfWords = { text: string; pages: number; incomplete?: true };

export async function pdfWords(bytes: Uint8Array, opts: { maxChars?: number; enough?: number } = {}): Promise<PdfWords> {
  const { maxChars = 60_000, enough = 300 } = opts;
  const quick = pdfText(bytes, maxChars);
  const unread = (pages: number): PdfWords => ({ text: "", pages, incomplete: true });
  if (quick.trust === "broken") return unread(quick.pages);
  const own: PdfWords | null = quick.trust === "whole" ? { text: quick.text, pages: quick.pages } : null;
  if (own && letters(own.text) >= enough) return own;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("pdf read timed out")), READ_LIMIT_MS); });
  deadline.catch(() => {});
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  const parts: string[] = [];
  let all = false;
  let failed = false;
  try {
    pdf = await Promise.race([getDocumentProxy(new Uint8Array(bytes), { stopAtErrors: true }), deadline]);
    let size = 0;
    let i = 1;
    for (; i <= pdf.numPages && size <= maxChars; i++) {
      const pg = await Promise.race([pdf.getPage(i), deadline]);
      const tc = await Promise.race([pg.getTextContent(), deadline]);
      const typed = await Promise.race([typedIn(pg), deadline]);
      if (!typed) break;
      const printed = tc.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join("");
      parts.push([printed, ...typed].join("\n").replace(/[ \t]+/g, " "));
      size += parts.at(-1)!.length;
    }
    all = i > pdf.numPages;
  } catch {
    // Timed out or unreadable.
    failed = true;
  } finally {
    clearTimeout(timer);
    // unpdf's type leaves out destroy(); call it when the object has it.
    void (pdf as unknown as { destroy?: () => Promise<void> } | undefined)?.destroy?.().catch(() => {});
  }
  const pages = pdf?.numPages ?? quick.pages;
  const text = parts.join("\n").trim();
  if (failed && own) return own;
  if (!all || text.length > maxChars) return unread(pages);
  if (own && letters(text) <= letters(own.text)) return own;
  // Words are in the file (the quick read saw signs of them) but none came out.
  return text || own ? { text, pages } : unread(pages);
}
