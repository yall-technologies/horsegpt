"use server";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const AUDIENCES = new Set(["everyone", "followers", "friends", "only_me"]);
const COMMENTERS = new Set(["everyone", "followers", "friends", "nobody"]);

export async function savePrefs(_: ActionResult, form: FormData): Promise<ActionResult> {
  const audience = field(form, "audience"), who = field(form, "who_comments");
  if (!AUDIENCES.has(audience) || !COMMENTERS.has(who)) return STALE;
  return told(await send("social_prefs_set", { p_audience: audience, p_who_comments: who, p_hide_counts: form.get("hide_counts") === "on", p_play_next: form.get("play_next") === "on" }), "Saved. New posts start this way.");
}
