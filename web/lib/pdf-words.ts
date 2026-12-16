import "server-only";
// The printed words of a PDF for AI models that can't take PDF files (our Ollama vision slots answer
// "invalid message format" to a PDF). Tries the quick no-package reader first (lib/pdf-text.ts, good for
// simple reports), then pdf.js through unpdf, which also reads the embedded-font PDFs that Chrome, labs and
// GlobalVetLink print. A scanned PDF is only a picture: both give back little or nothing.
import { getDocumentProxy } from "unpdf";
import { pdfText } from "@/lib/pdf-text";

const letters = (t: string) => t.replace(/\s+/g, "").length;

export async function pdfWords(bytes: Uint8Array, opts: { maxPages?: number; maxChars?: number; enough?: number } = {}): Promise<{ text: string; pages: number }> {
  const { maxPages = 6, maxChars = 60_000, enough = 300 } = opts;
  const quick = pdfText(bytes, maxChars);
  if (letters(quick.text) >= enough) return quick;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const parts: string[] = [];
    for (let i = 1; i <= Math.min(pdf.numPages, maxPages); i++) {
      const tc = await (await pdf.getPage(i)).getTextContent();
      parts.push(tc.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join(""));
    }
    const text = parts.join("\n").replace(/[ \t]+/g, " ").trim().slice(0, maxChars);
    return letters(text) > letters(quick.text) ? { text, pages: pdf.numPages } : quick;
  } catch {
    return quick;
  }
}

/** Enough printed words to read (not a few stray marks from a scanned page). */
export const hasWords = (t: string, min = 40) => letters(t) >= min;
