"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { NOTE_MAX } from "../config/limits";
import { GONE, SIGN_IN, idIn, sorry, text } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

export async function savePick(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const card = idIn(f, "card");
  if (!card) return GONE;
  const p = { win_entry: idIn(f, "win"), place_entry: idIn(f, "place"), show_entry: idIn(f, "show"), exacta_first: idIn(f, "ex1"), exacta_second: idIn(f, "ex2") };
  if (!Object.values(p).some(Boolean)) return { ok: false, message: "Pick at least one horse." };
  if (Boolean(p.exacta_first) !== Boolean(p.exacta_second)) return { ok: false, message: "First and second in order needs both horses." };
  if (p.exacta_first && p.exacta_first === p.exacta_second) return { ok: false, message: "Pick two different horses for first and second." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("race_picks").upsert({ card_id: card, user_id: userId, ...p, note: text(f, "note", NOTE_MAX) || null, best: f.get("best") === "1" }, { onConflict: "card_id,user_id" });
  if (error) return sorry("pick", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "Your pick is saved. It's scored when the results are in." };
}
