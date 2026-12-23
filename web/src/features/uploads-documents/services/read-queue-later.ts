import "server-only";
import { after } from "next/server";
import type { FileRead } from "../domain/extract-core";
import { getSwitches } from "@core/switches/get-switches";
import { drainReadQueue } from "./read-queue";

/** Runs the reading queue once the answer has been sent, so nobody waits for it. "Stop AI" stops it too. */
export async function readQueueLater(reads: { path?: string | null; read: FileRead | null }[] = []): Promise<void> {
  if ((await getSwitches()).stopAi) return;
  const known = new Map(reads.flatMap((r) => (r.path && r.read ? [[r.path, r.read] as const] : [])));
  after(() => drainReadQueue(known).catch((e: Error) => console.error("[uploads] reading queue:", e.message)));
}
