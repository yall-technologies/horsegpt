import "server-only";
import { pdfText } from "./pdf-text";
import { wholeLines } from "./whole-lines";
import { getDocumentProxy } from "unpdf";
import { letters } from "../domain/pdf-words-shared";

// pdf.js can hang on a damaged or empty PDF: one limit for the whole read, then use the quick read
// plus any pages already read. The timer is always cleared and pdf.js is always closed.
const READ_LIMIT_MS = 8_000;


// `incomplete`: the file has text that couldn't be read for sure. The text is then empty, never a part of it.
export type PdfWords = { text: string; pages: number; incomplete?: true };

export async function pdfWords(bytes: Uint8Array, opts: { maxPages?: number; maxChars?: number; enough?: number } = {}): Promise<PdfWords> {
  const { maxPages = 6, maxChars = 60_000, enough = 300 } = opts;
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
  try {
    pdf = await Promise.race([getDocumentProxy(new Uint8Array(bytes)), deadline]);
    for (let i = 1; i <= Math.min(pdf.numPages, maxPages); i++) {
      const tc = await Promise.race([pdf.getPage(i).then((pg) => pg.getTextContent()), deadline]);
      parts.push(tc.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join(""));
    }
    all = true;
  } catch {
    // Timed out or unreadable: a half-read file is not used.
  } finally {
    clearTimeout(timer);
    // unpdf's type leaves out destroy(); call it when the object has it.
    void (pdf as unknown as { destroy?: () => Promise<void> } | undefined)?.destroy?.().catch(() => {});
  }
  if (!all) return own ?? unread(quick.pages);
  const whole = parts.join("\n").replace(/[ \t]+/g, " ").trim();
  const text = wholeLines(whole, maxChars);
  const pages = pdf?.numPages ?? parts.length;
  if (own && letters(text) <= letters(own.text)) return own;
  // Words are in the file (the quick read saw signs of them) but none came out.
  if (!text && (whole || !own)) return unread(pages);
  return { text, pages };
}
