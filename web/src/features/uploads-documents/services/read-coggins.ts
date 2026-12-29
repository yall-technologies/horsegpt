import "server-only";
import { NoModelAvailable, noAiNow, readStructured } from "@core/ai";
import type { CogginsReading } from "../domain/coggins-scan";
import type { CogginsContent } from "./coggins-content";
import { cogginsRequest } from "./coggins-request";

export type CogginsRead = { read: CogginsReading; model: string } | { read: null; error: string; noAi: boolean; aiDown: boolean };

/** Reads one Coggins paper for the line. noAi: nobody was there to ask. aiDown: somebody was, and stumbled. */
export async function readCoggins(opened: CogginsContent, userId: string): Promise<CogginsRead> {
  try {
    const { output, model } = await readStructured(await cogginsRequest(opened, userId));
    return { read: output, model };
  } catch (e) {
    return { read: null, error: (e as Error).message, noAi: noAiNow(e), aiDown: e instanceof NoModelAvailable && e.down };
  }
}
