import "server-only";
import { readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { COGGINS_TASK, CogginsReading } from "../domain/coggins-scan";
import { paperContent, type Paper } from "./paper-content";

/** Reads one paper with the Coggins form. Null when the AI can't be given its picture or its words. */
export async function askCoggins(paper: Paper, userId?: string): Promise<CogginsReading | null> {
  const content = await paperContent(paper, "Read this Coggins test.");
  if (!content) return null;
  const { output } = await readStructured({
    system: await livePrompt("uploads.coggins", { task: COGGINS_TASK }), schema: CogginsReading, ...(userId ? { usage: { userId } } : {}),
    messages: [{ role: "user", content }],
  });
  return output;
}
