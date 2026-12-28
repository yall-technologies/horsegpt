"use server";
import { revalidatePath } from "next/cache";
import { runWrite, type Written } from "../services/run-write";
import type { MarkPart, NPoint } from "../domain/run-types";

/** Moves, adds or (atMs null) takes off one crossing. The run time and splits follow, and the change is kept with who made it. */
export async function setMarkAction(logId: string, mark: { part: MarkPart; spot: string; atMs: number | null; at?: NPoint }): Promise<Written<null>> {
  const r = await runWrite<null>("video_mark_set", {
    p_log: logId, p_part: mark.part, p_spot: mark.spot, p_at_ms: mark.atMs === null ? null : Math.round(mark.atMs), p_x: mark.at?.x ?? null, p_y: mark.at?.y ?? null,
  });
  if (r.ok) revalidatePath(`/video/${logId}`);
  return r;
}
