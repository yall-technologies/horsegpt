import "server-only";
import type { ModelMessage } from "@core/ai/sdk-types";
import type { z } from "zod";
import { readStructured, type ModelChoice } from "@core/ai";
import { VISION_MAX_IMAGES, type ReviewKind } from "../domain/kinds";
import { noSoundClaims } from "../domain/prompts";
import { systemFor } from "./system-for";
import { SCHEMAS } from "../domain/schemas";

const MODEL_NAME_MAX = 80, ERROR_SHOWN = 300;

// The one door to the model for video and photo looks. It only ever sends still IMAGES (JPEG frames the
// phone took from the video, or photos the phone made smaller) - never raw video - in ONE call of at most
// VISION_MAX_IMAGES pictures, and asks for a structured answer (zod schema). Model order is the same as
// chat (lib/ai.ts readStructured: "fast" first, the other model if it fails). In tests the stand-in model
// is the Ollama slot (OLLAMA_MODEL=mock), so that slot goes first there.

export type VisionImage = { data: Uint8Array; label: string };
export type VisionOk = { ok: true; answer: Record<string, unknown>; model: string };
export type VisionFail = { ok: false; error: string };

const choice = (): ModelChoice => (process.env.OLLAMA_MODEL === "mock" ? "deep" : "fast");

export async function runVision(opts: { kind: ReviewKind; images: VisionImage[]; context: string }): Promise<VisionOk | VisionFail> {
  const images = opts.images.slice(0, VISION_MAX_IMAGES);
  if (!images.length) return { ok: false, error: "Add at least one picture." };
  const content: Extract<ModelMessage, { role: "user" }>["content"] = [{ type: "text", text: opts.context }];
  images.forEach((img, i) => {
    content.push({ type: "text", text: `Picture ${i + 1}: ${img.label}` });
    content.push({ type: "file", data: img.data, mediaType: "image/jpeg" });
  });
  const schema = SCHEMAS[opts.kind] as z.ZodType<Record<string, unknown>>;
  try {
    const system = await systemFor(opts.kind);
    const { output, model } = await readStructured({ system, messages: [{ role: "user", content }], schema, choice: choice() });
    const parsed = schema.safeParse(output);
    if (!parsed.success) return { ok: false, error: "The AI's answer came back in a shape we couldn't use. Try again." };
    const answer = opts.kind === "gait" ? noSoundClaims(parsed.data) : parsed.data;
    return { ok: true, answer: answer as Record<string, unknown>, model: model.slice(0, MODEL_NAME_MAX) };
  } catch (e) {
    console.error("[vision] model call failed:", (e as Error).message.slice(0, ERROR_SHOWN));
    return { ok: false, error: "The AI is busy or couldn't be reached. Your pictures are saved on this screen: try again in a minute." };
  }
}
