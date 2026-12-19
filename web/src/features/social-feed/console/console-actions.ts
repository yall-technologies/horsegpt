"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid, parseAudience } from "../domain/social-core";
import { socialLimits } from "../config/limits";
import { socialSwitch } from "../config/switches";
import { cancelScheduled, schedulePost } from "./console-data";

export type ConsoleState = { error?: string; done?: boolean };
const PATH = "/feed/console";

export async function scheduleAction(_: ConsoleState, form: FormData): Promise<ConsoleState> {
  if (!(await getMe())) return { error: "Sign in again." };
  if (!(await socialSwitch("social_console"))) return { error: "Scheduling is switched off right now." };
  const body = String(form.get("body") ?? "").trim();
  const max = (await socialLimits()).social_post_max_chars;
  if (!body) return { error: "Write the post first." };
  if (body.length > max) return { error: `Keep it under ${max} characters.` };
  const at = new Date(String(form.get("post_at") ?? ""));
  if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) return { error: "Pick a time in the future." };
  const a = parseAudience(form.get("audience"));
  if (!a || a.audience === "team") return { error: "Pick who sees it." };
  const r = await schedulePost({ body, audience: a.audience, post_at: at.toISOString() });
  if (!r.ok) return { error: r.error };
  revalidatePath(PATH);
  return { done: true };
}

export async function cancelScheduledAction(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (isUuid(id)) await cancelScheduled(id);
  revalidatePath(PATH);
}
