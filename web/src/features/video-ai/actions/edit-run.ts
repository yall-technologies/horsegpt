"use server";
import { revalidatePath } from "next/cache";
import { runWrite, type Written } from "../services/run-write";
import type { RunNumbers } from "../domain/run-types";

export type RunEdit = Partial<{ animal: string | null; run_on: string; arena: string; place: string; event_name: string; ground: string; pattern: string; size: string; tags: string[]; with_mount: boolean; notes: string; numbers: RunNumbers }>;

/** Changes only the facts that are sent. */
export async function editRunAction(logId: string, change: RunEdit): Promise<Written<null>> {
  const r = await runWrite<null>("video_run_edit", { p_log: logId, p: change });
  if (r.ok) { revalidatePath(`/video/${logId}`); revalidatePath("/video"); }
  return r;
}
