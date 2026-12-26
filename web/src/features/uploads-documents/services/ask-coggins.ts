import "server-only";
import { readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { liveNumbers } from "@core/policy/live";
import { COGGINS_TASK, CogginsReading } from "../domain/coggins-scan";
import { hasWords } from "./has-words";
import { heicAsJpeg } from "./heic-as-jpeg";
import { pdfWords } from "./pdf-words";

type Content = Parameters<typeof readStructured>[0]["messages"][number]["content"];
type Paper = { bytes: Uint8Array; isPdf: boolean; mediaType?: string };

/** What goes to the AI. PDFs go as their printed text: our vision models take photos but refuse PDF files. Null for a scanned PDF or a photo that will not open. */
async function contentOf({ bytes, isPdf, mediaType }: Paper): Promise<Content | null> {
  if (!isPdf) {
    const heic = /^image\/hei[cf]$/.test(mediaType ?? "");
    const data = heic ? await heicAsJpeg(bytes) : bytes;
    return data && [{ type: "text", text: "Read this Coggins test." }, { type: "file", data, mediaType: heic || !mediaType ? "image/jpeg" : mediaType }];
  }
  const limits = await liveNumbers(["coggins_pdf_pages", "coggins_pdf_letters", "coggins_pdf_enough"]);
  const { text } = await pdfWords(bytes, { maxPages: limits.coggins_pdf_pages, maxChars: limits.coggins_pdf_letters, enough: limits.coggins_pdf_enough });
  return hasWords(text) ? [{ type: "text", text: `Read this Coggins test. This is the printed text of the PDF:\n\n${text}` }] : null;
}

/** Reads one paper with the Coggins form. Null when the AI can't be given its picture or its words. */
export async function askCoggins(paper: Paper, userId?: string): Promise<CogginsReading | null> {
  const content = await contentOf(paper);
  if (!content) return null;
  const { output } = await readStructured({
    system: await livePrompt("uploads.coggins", { task: COGGINS_TASK }), schema: CogginsReading, ...(userId ? { usage: { userId } } : {}),
    messages: [{ role: "user", content } as Parameters<typeof readStructured>[0]["messages"][number]],
  });
  return output;
}
