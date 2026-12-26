import "server-only";
import type { z } from "zod";
import type { ModelMessage } from "@core/ai/sdk-types";
import { readStructured, type ModelChoice } from "@core/ai";
import { noSoundClaims } from "../domain/prompts";
import { FrameAnswer, NotesAnswer } from "../domain/run-notes";
import { systemFor } from "./system-for";

export type RunQuestion = { task: "notes" | "frame"; facts: string; pictures: { data: Uint8Array; label: string }[] };
const MODEL_NAME_MAX = 80;
const choice = (): ModelChoice => (process.env.OLLAMA_MODEL === "mock" ? "deep" : "fast");

/** One call to the AI about one run: its measured numbers and, when sent, still pictures. Never the video itself. */
export async function askRun(q: RunQuestion): Promise<{ ok: true; answer: NotesAnswer | FrameAnswer; model: string } | { ok: false; error: string }> {
  const content: Extract<ModelMessage, { role: "user" }>["content"] = [{ type: "text", text: q.facts }];
  for (const p of q.pictures) content.push({ type: "text", text: p.label }, { type: "file", data: p.data, mediaType: "image/jpeg" });
  const schema: z.ZodType<NotesAnswer | FrameAnswer> = q.task === "notes" ? NotesAnswer : FrameAnswer;
  try {
    const { output, model } = await readStructured({ system: await systemFor(q.task), messages: [{ role: "user", content }], schema, choice: choice() });
    const parsed = schema.safeParse(output);
    if (!parsed.success) return { ok: false, error: "The AI's answer came back in a shape we couldn't use. Try again." };
    return { ok: true, answer: noSoundClaims(parsed.data), model: model.slice(0, MODEL_NAME_MAX) };
  } catch (e) {
    console.error("[video] ask about a run failed:", (e as Error).message);
    return { ok: false, error: "The AI is busy or couldn't be reached. Try again in a minute." };
  }
}
