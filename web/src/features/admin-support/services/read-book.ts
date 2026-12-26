import "server-only";
import { checkEndpoint } from "@core/net";
import { pdfWords } from "@features/uploads-documents/server";

export type Book = { text: string; pages: number } | { error: string };

const PDF_START = "%PDF-", MS = 1000, BYTES_PER_MB = 1_048_576, LETTERS_A_PAGE = 20_000;
const OPENED = "Open the book yourself, then copy the address of the PDF.";

/** Reads a rulebook PDF from its public web address: no private addresses, no redirects, and no file over the size limit. */
export async function readBook(address: string, limits: { megabytes: number; seconds: number; pages: number }): Promise<Book> {
  const at = await checkEndpoint(address);
  if (!at.ok) return { error: at.reason };
  let bytes: Uint8Array;
  try {
    const res = await fetch(at.url, { redirect: "manual", signal: AbortSignal.timeout(limits.seconds * MS), headers: { accept: "application/pdf" } });
    if (res.status !== 200 || !res.body) return { error: `That address didn't send a file. ${OPENED}` };
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.length;
      if (size > limits.megabytes * BYTES_PER_MB) return { error: `That file is over ${limits.megabytes} MB, the limit in Settings.` };
      parts.push(part);
    }
    bytes = new Uint8Array(Buffer.concat(parts));
  } catch { return { error: "That site didn't answer in time. Try again." }; }
  if (new TextDecoder().decode(bytes.slice(0, PDF_START.length)) !== PDF_START) return { error: `That address isn't a PDF. ${OPENED}` };
  const read = await pdfWords(bytes, { maxPages: limits.pages, maxChars: limits.pages * LETTERS_A_PAGE, enough: Infinity, limitMs: limits.seconds * MS });
  if (read.pages > limits.pages) return { error: `That book has ${read.pages} pages, over the limit of ${limits.pages} in Settings.` };
  if ((read.pagesRead ?? 0) < read.pages) return { error: `Only ${read.pagesRead ?? 0} of ${read.pages} pages were read in time, so nothing was saved. Try again, or allow more seconds in Settings.` };
  return /[a-z]{3}/i.test(read.text) ? read : { error: "No words could be read in that PDF. It may be pictures of pages." };
}
