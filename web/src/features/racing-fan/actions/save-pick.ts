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
  // Only when the form showed the box. Left out, a best pick already saved stays as it is.
  const best = f.has("best_shown") ? { best: f.get("best") === "1" } : {};
  const { error } = await sb.from("race_picks").upsert({ card_id: card, user_id: userId, ...p, note: text(f, "note", NOTE_MAX) || null, ...best }, { onConflict: "card_id,user_id" });
  if (error && /row-level security/.test(error.message)) return { ok: false, message: "This race is closed, or it isn't yours to change." };
  if (error) return sorry("pick", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "Your pick is saved. It's scored when the results are in." };
}
