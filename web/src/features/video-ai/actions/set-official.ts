"use server";
import { revalidatePath } from "next/cache";
import { runWrite, type Written } from "../services/run-write";

export type OfficialChoice = { from: "none" } | { from: "typed"; ms: number } | { from: "saved_result" | "show_result"; result: string };

/** The official time always wins over the time from the video. Answers with the time the run now has. */
export async function setOfficialAction(logId: string, pick: OfficialChoice): Promise<Written<number | null>> {
  const r = await runWrite<number | null>("video_run_official", {
    p_log: logId, p_from: pick.from, p_result: "result" in pick ? pick.result : null, p_ms: "ms" in pick ? Math.round(pick.ms) : null,
  });
  if (r.ok) revalidatePath(`/video/${logId}`);
  return r;
}
