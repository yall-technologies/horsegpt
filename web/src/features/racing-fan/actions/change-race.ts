"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { zonedToUtc } from "@/lib/care-dates";
import type { ActionResult } from "@/components/community/action-form";
import { LINK_MAX } from "../config/limits";
import { oneRace } from "../data/races";
import { GONE, SIGN_IN, idIn, sorry, text } from "./said";

/** Post time and video links of a race I added. */
export async function changeRace(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = idIn(f, "card");
  const { race } = id ? await oneRace(id) : { race: null };
  if (!race) return GONE;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const time = text(f, "time");
  if (time && !/^\d{2}:\d{2}$/.test(time)) return { ok: false, message: "Pick the post time, or leave it empty." };
  const change = { stream_url: text(f, "stream", LINK_MAX) || null, replay_url: text(f, "replay", LINK_MAX) || null, ...(f.has("time") ? { starts_at: time ? zonedToUtc(race.race_date, time, await getTz()) : null } : {}) };
  const { data, error } = await sb.from("race_cards").update(change).eq("id", race.id).select("id");
  if (error) return sorry("change race", error);
  if (!data?.length) return { ok: false, message: "That isn't yours to change." };
  revalidatePath(`/race-picks/${race.id}`);
  return { ok: true, message: "Saved." };
}

export async function deleteRace(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = idIn(f, "card");
  if (!id) return GONE;
  const { sb } = await db();
  const { data, error } = await sb.from("race_cards").delete().eq("id", id).select("id");
  if (error) return sorry("delete race", error);
  if (!data?.length) return { ok: false, message: "That isn't yours to delete." };
  revalidatePath("/race-picks", "layout");
  redirect("/race-picks?deleted=1");
}
