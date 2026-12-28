"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { COMMENT_CHARS } from "../config/limits";
import { HOURS_PER_DAY, SEC_PER_HOUR } from "../domain/measures";
import { MS_PER_SECOND } from "@core/config/units";
import type { CoachState } from "./share-ride";

const MAX_VIDEO_MS = HOURS_PER_DAY * SEC_PER_HOUR * MS_PER_SECOND;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A comment at a time in the video (coach or rider).
export async function addVideoComment(_: CoachState, form: FormData): Promise<CoachState> {
  const log = String(form.get("log") ?? "");
  const atMs = Math.max(0, Math.min(MAX_VIDEO_MS, Math.round(Number(form.get("at_ms") ?? 0)) || 0));
  const body = String(form.get("body") ?? "").trim().slice(0, COMMENT_CHARS);
  if (!UUID.test(log)) return { error: "Reload and try again." };
  if (!body) return { error: "Write a comment first." };
  const sb = await supabaseServer();
  const { error } = await sb.from("video_comments").insert({ training_log_id: log, at_ms: atMs, body });
  if (error) return { error: /row-level/i.test(error.message) ? "You can't comment on this ride any more." : "The comment didn't save. Try again." };
  revalidatePath(`/coaching/${log}`);
  return { done: "Comment added." };
}
