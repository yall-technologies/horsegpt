import "server-only";
import type { ModelMessage } from "@core/ai/sdk-types";
import { NoModelAvailable, noAiNow, readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { FlyerReadSchema, type FlyerRead } from "../domain/flyer";
import { pdfPictures } from "./pdf-pictures";
import { pdfWords } from "./pdf-words";
import { IMAGE_TYPES } from "../domain/uploads-ai-shared";
import { FILE } from "../config/limits";

// Reads an event flyer, prize list or show bill (the 'flyer' kind): a photo goes in as a picture, a PDF as its text
// when it has a text layer, or its scanned pages as pictures. The answer only fills a draft event the member checks before saving.
export async function readFlyer(file: { name: string; type: string }, bytes: Uint8Array, userId: string): Promise<{ read: FlyerRead | null; error: string | null; model?: string; noAi?: boolean; aiDown?: boolean }> {
  const intro = { type: "text" as const, text: `File name: ${file.name}. This is an event flyer. Read it and fill the schema.` };
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const isPdf = file.type === "application/pdf" || ext === "pdf";
  let content: Extract<ModelMessage, { role: "user" }>["content"];
  if (isPdf) {
    const { text, pages } = await pdfWords(bytes);
    if (text.replace(/\s+/g, "").length > FILE.flyerTextMinChars) content = [intro, { type: "text", text: `Text of the PDF (${pages || "?"} pages):\n${text.slice(0, FILE.pdfTextMaxChars)}` }];
    else {
      const photos = await pdfPictures(bytes);
      content = [intro, ...(photos?.map((data) => ({ type: "file" as const, data, mediaType: "image/jpeg" })) ?? [{ type: "file" as const, data: bytes, mediaType: "application/pdf" }])];
    }
  } else {
    content = [intro, { type: "file", data: bytes, mediaType: file.type.startsWith("image/") ? file.type : IMAGE_TYPES[ext] ?? "image/jpeg" }];
  }
  try {
    const { output, model } = await readStructured({ job: "papers", system: await livePrompt("uploads.flyer"), messages: [{ role: "user", content }], schema: FlyerReadSchema, usage: { userId } });
    const parsed = FlyerReadSchema.safeParse(output);
    return parsed.success ? { read: parsed.data, error: null, model } : { read: null, error: "The model's answer didn't fit the form" };
  } catch (e) {
    return { read: null, error: (e as Error).message, noAi: noAiNow(e), aiDown: e instanceof NoModelAvailable && e.down };
  }
}
