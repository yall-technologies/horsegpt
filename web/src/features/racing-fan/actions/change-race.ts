"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { LINK_MAX } from "../config/limits";
import { newPostTime } from "../domain/post-time";
import { oneRace } from "../data/races";
import { GONE, RACE_NOT_LOADED, SIGN_IN, idIn, sorry, text } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

/** Post time and video links of a race I added. */
export async function changeRace(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const id = idIn(f, "card");
  const { state, race } = id ? await oneRace(id) : { state: "none", race: null };
  if (state !== "ok" && state !== "none") return RACE_NOT_LOADED;
  if (!race) return GONE;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const time = text(f, "time");
  if (time && !/^\d{2}:\d{2}$/.test(time)) return { ok: false, message: "Pick the post time, or leave it empty." };
  const change = { stream_url: text(f, "stream", LINK_MAX) || null, replay_url: text(f, "replay", LINK_MAX) || null, ...(f.has("time") ? newPostTime(race, time) : {}) };
  const { data, error } = await sb.from("race_cards").update(change).eq("id", race.id).select("id");
  if (error) return sorry("change race", error);
  if (!data?.length) return { ok: false, message: "That isn't yours to change." };
  revalidatePath(`/race-picks/${race.id}`);
  return { ok: true, message: "Saved." };
}
