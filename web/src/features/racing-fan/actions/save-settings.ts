"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { SIGN_IN, sorry, text } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

const SHOWS = ["members", "friends", "only_me"];
/** Who sees how I play, whether results stay hidden until I tap, and which notices I get. */
export async function saveSettings(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const shows = text(f, "shows"), on = (k: string) => f.get(k) === "on";
  if (!SHOWS.includes(shows)) return { ok: false, message: "Pick who can see how you play." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("race_players").upsert({ user_id: userId, shows, hide_results: on("hide_results"), tell_scored: on("tell_scored"), tell_scratched: on("tell_scratched"), tell_entered: on("tell_entered"), tell_soon: on("tell_soon") }, { onConflict: "user_id" });
  if (error) return sorry("player settings", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "Saved." };
}
