"use server";
import { revalidatePath } from "next/cache";
import { runWrite, type Written } from "../services/run-write";
import type { Audience } from "../domain/run-types";

export async function setAudienceAction(logId: string, audience: Audience): Promise<Written<Audience>> {
  const r = await runWrite<Audience>("video_run_audience", { p_log: logId, p_audience: audience });
  if (r.ok) revalidatePath(`/video/${logId}`);
  return r;
}
