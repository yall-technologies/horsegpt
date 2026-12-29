"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, idIn, sorry } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

/** Scratch a horse or put it back. */
export async function scratchRunner(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const id = idIn(f, "entry"), card = idIn(f, "card"), on = f.get("on") === "1";
  if (!id || !card) return GONE;
  const { sb } = await db();
  const { data, error } = await sb.from("race_entries").update({ scratched: on }).eq("id", id).select("id");
  if (error) return sorry("scratch", error);
  if (!data?.length) return { ok: false, message: "That isn't yours to change." };
  revalidatePath(`/race-picks/${card}`);
  return { ok: true, message: on ? "Marked scratched." : "Back in the race." };
}
