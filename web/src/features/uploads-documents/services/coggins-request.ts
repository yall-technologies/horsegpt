import "server-only";
import { livePrompt } from "@core/ai/prompts";
import { COGGINS_TASK, CogginsReading } from "../domain/coggins-scan";
import type { CogginsContent } from "./coggins-content";

/** What the AI is asked about one Coggins paper, the same from the scan screen and from the line. */
export async function cogginsRequest({ content }: CogginsContent, userId: string) {
  return { job: "papers" as const, system: await livePrompt("uploads.coggins", { task: COGGINS_TASK }), schema: CogginsReading, usage: { userId }, messages: [{ role: "user" as const, content }] };
}
