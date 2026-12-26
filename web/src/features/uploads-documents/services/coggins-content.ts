import "server-only";
import type { readStructured } from "@core/ai";
import { liveNumbers } from "@core/policy/live";
import { hasWords } from "./has-words";
import { heicAsJpeg } from "./heic-as-jpeg";
import { pdfWords } from "./pdf-words";

export type CogginsContent = Parameters<typeof readStructured>[0]["messages"][number]["content"];
type Paper = { bytes: Uint8Array; isPdf: boolean; mediaType?: string };

/** What goes to the AI. PDFs go as their printed text: our vision models take photos but refuse PDF files. Null for a scanned PDF or a photo that will not open. */
export async function cogginsContent({ bytes, isPdf, mediaType }: Paper): Promise<CogginsContent | null> {
  if (!isPdf) {
    const heic = /^image\/hei[cf]$/.test(mediaType ?? "");
    const data = heic ? await heicAsJpeg(bytes) : bytes;
    return data ? [{ type: "text", text: "Read this Coggins test." }, { type: "file", data, mediaType: heic || !mediaType ? "image/jpeg" : mediaType }] : null;
  }
  const limits = await liveNumbers(["coggins_pdf_pages", "coggins_pdf_letters", "coggins_pdf_enough"]);
  const { text } = await pdfWords(bytes, { maxPages: limits.coggins_pdf_pages, maxChars: limits.coggins_pdf_letters, enough: limits.coggins_pdf_enough });
  return hasWords(text) ? [{ type: "text", text: `Read this Coggins test. This is the printed text of the PDF:\n\n${text}` }] : null;
}
