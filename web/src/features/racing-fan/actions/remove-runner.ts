"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, idIn, sorry } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

export async function removeRunner(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const id = idIn(f, "entry"), card = idIn(f, "card");
  if (!id || !card) return GONE;
  const { sb } = await db();
  const { data, error } = await sb.from("race_entries").delete().eq("id", id).select("id");
  if (error) return sorry("remove horse", error);
  // The page stays as it is, so the reason can be read.
  if (!data?.length) return { ok: false, message: "Nothing was taken out. This race is closed, or the horse was already gone." };
  revalidatePath(`/race-picks/${card}`);
  return { ok: true, message: "Taken out." };
}
