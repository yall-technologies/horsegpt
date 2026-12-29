import "server-only";
import { readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { COGGINS_TASK, CogginsReading } from "../domain/coggins-scan";
import type { CogginsContent } from "./coggins-content";

/** Reads one paper with the Coggins form. */
export async function askCoggins(content: CogginsContent, userId?: string): Promise<CogginsReading> {
  const { output } = await readStructured({
    job: "papers", system: await livePrompt("uploads.coggins", { task: COGGINS_TASK }), schema: CogginsReading, ...(userId ? { usage: { userId } } : {}),
    messages: [{ role: "user", content } as Parameters<typeof readStructured>[0]["messages"][number]],
  });
  return output;
}
