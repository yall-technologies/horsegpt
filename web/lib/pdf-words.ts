import "server-only";
// The printed words of a PDF for AI models that can't take PDF files (our Ollama vision slots answer
// "invalid message format" to a PDF). Tries the quick no-package reader first (lib/pdf-text.ts, good for
// simple reports), then pdf.js through unpdf, which also reads the embedded-font PDFs that Chrome, labs and
// GlobalVetLink print. A scanned PDF is only a picture: both give back little or nothing.
import { getDocumentProxy } from "unpdf";
import { pdfText } from "@/lib/pdf-text";

const letters = (t: string) => t.replace(/\s+/g, "").length;

// pdf.js can hang on a damaged or empty PDF: one limit for the whole read, then use the quick read
// plus any pages already read. The timer is always cleared and pdf.js is always closed.
const READ_LIMIT_MS = 8_000;

export async function pdfWords(bytes: Uint8Array, opts: { maxPages?: number; maxChars?: number; enough?: number } = {}): Promise<{ text: string; pages: number }> {
  const { maxPages = 6, maxChars = 60_000, enough = 300 } = opts;
  const quick = pdfText(bytes, maxChars);
  if (letters(quick.text) >= enough) return quick;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("pdf read timed out")), READ_LIMIT_MS); });
  deadline.catch(() => {});
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  const parts: string[] = [];
  try {
    pdf = await Promise.race([getDocumentProxy(new Uint8Array(bytes)), deadline]);
    for (let i = 1; i <= Math.min(pdf.numPages, maxPages); i++) {
      const tc = await Promise.race([pdf.getPage(i).then((pg) => pg.getTextContent()), deadline]);
      parts.push(tc.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join(""));
    }
  } catch {
    // Timed out or unreadable: keep the pages read so far.
  } finally {
    clearTimeout(timer);
    // unpdf's type leaves out destroy(); call it when the object has it.
    void (pdf as unknown as { destroy?: () => Promise<void> } | undefined)?.destroy?.().catch(() => {});
  }
  const text = parts.join("\n").replace(/[ \t]+/g, " ").trim().slice(0, maxChars);
  return letters(text) > letters(quick.text) ? { text, pages: pdf?.numPages ?? parts.length } : quick;
}

/** Enough printed words to read (not a few stray marks from a scanned page). */
export const hasWords = (t: string, min = 40) => letters(t) >= min;
