import "server-only";
import type { ModelMessage } from "@core/ai/sdk-types";
import { NoModelAvailable, noAiNow, readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { COGGINS_TASK, CogginsReading } from "../domain/coggins-scan";
import { hasWords } from "./has-words";
import { pdfWords } from "./pdf-words";

const PDF_READ = { maxPages: 4, maxChars: 20_000, enough: 120 };

/** Why nothing was read: no_words = a scanned PDF our reading models refuse; no_ai = nobody was there to ask; ai_down = it was there and stumbled. */
export type CogginsRead = { read: CogginsReading; model: string } | { read: null; why: "no_words" | "no_ai" | "ai_down" | "failed"; error: string };

/** Reads one Coggins paper, for the scan screen and for the line. PDFs go to the AI as their printed text: our vision models take photos but refuse PDF files. */
export async function readCoggins(file: { name: string; type: string }, bytes: Uint8Array, userId: string): Promise<CogginsRead> {
  let content: Extract<ModelMessage, { role: "user" }>["content"] = [{ type: "text", text: "Read this Coggins test." }, { type: "file", data: bytes, mediaType: "image/jpeg" }];
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const { text } = await pdfWords(bytes, PDF_READ);
    if (!hasWords(text)) return { read: null, why: "no_words", error: "a PDF with no printed words" };
    content = [{ type: "text", text: `Read this Coggins test. This is the printed text of the PDF:\n\n${text}` }];
  }
  try {
    const { output, model } = await readStructured({
      job: "papers", system: await livePrompt("uploads.coggins", { task: COGGINS_TASK }), schema: CogginsReading, usage: { userId }, messages: [{ role: "user", content }],
    });
    return { read: output, model };
  } catch (e) {
    const why = noAiNow(e) ? "no_ai" : e instanceof NoModelAvailable && e.down ? "ai_down" : "failed";
    return { read: null, why, error: (e as Error).message };
  }
}
