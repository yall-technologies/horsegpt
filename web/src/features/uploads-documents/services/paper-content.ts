import "server-only";
import type { readStructured } from "@core/ai";
import { hasWords } from "./has-words";
import { heicAsJpeg } from "./heic-as-jpeg";
import { pdfWords } from "./pdf-words";

type Content = Extract<Parameters<typeof readStructured>[0]["messages"][number], { role: "user" }>["content"];
export type Paper = { bytes: Uint8Array; isPdf: boolean; mediaType?: string };
const PDF_LIMITS = { maxPages: 4, maxChars: 20_000 };

/** What goes to the AI. PDFs go as their printed text: our vision models take photos but refuse PDF files. Null for a scanned PDF or a photo that will not open. */
export async function paperContent({ bytes, isPdf, mediaType }: Paper, ask: string): Promise<Content | null> {
  if (!isPdf) {
    const heic = /^image\/hei[cf]$/.test(mediaType ?? "");
    const data = heic ? await heicAsJpeg(bytes) : bytes;
    return data && [{ type: "text", text: ask }, { type: "file", data, mediaType: heic || !mediaType ? "image/jpeg" : mediaType }];
  }
  const { text } = await pdfWords(bytes, PDF_LIMITS);
  return hasWords(text) ? [{ type: "text", text: `${ask} This is the printed text of the PDF:\n\n${text}` }] : null;
}
