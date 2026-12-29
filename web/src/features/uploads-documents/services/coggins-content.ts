import "server-only";
import type { ModelMessage } from "@core/ai/sdk-types";
import { hasWords } from "./has-words";
import { pdfPictures } from "./pdf-pictures";
import { pdfWords } from "./pdf-words";
import { photoForReading } from "./photo-for-reading";

const PDF_READ = { maxPages: 4, maxChars: 20_000, enough: 120 };
/** scans: how many scanned pages it holds, because two pages can be two horses' papers. */
export type CogginsContent = { content: Extract<ModelMessage, { role: "user" }>["content"]; scans: number };

/** What the AI is shown of a Coggins paper: a photo, a PDF's printed words, or a scanned PDF's pages as photos. Null when it won't open. */
export async function cogginsContent(file: { name: string; type: string }, bytes: Uint8Array): Promise<CogginsContent | null> {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const words = isPdf ? (await pdfWords(bytes, PDF_READ)).text : "";
  if (hasWords(words)) return { content: [{ type: "text", text: `Read this Coggins test. This is the printed text of the PDF:\n\n${words}` }], scans: 0 };
  const photo = isPdf ? null : await photoForReading(bytes);
  const photos = isPdf ? await pdfPictures(bytes) : photo && [photo];
  if (!photos) return null;
  return { content: [{ type: "text", text: "Read this Coggins test." }, ...photos.map((data) => ({ type: "file" as const, data, mediaType: "image/jpeg" }))], scans: isPdf ? photos.length : 0 };
}
