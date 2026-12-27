"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, idIn, sorry } from "../data/said";

export async function removeRunner(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = idIn(f, "entry"), card = idIn(f, "card");
  if (!id || !card) return GONE;
  const { sb } = await db();
  const { error } = await sb.from("race_entries").delete().eq("id", id);
  if (error) return sorry("remove horse", error);
  revalidatePath(`/race-picks/${card}`);
  return { ok: true, message: "Taken out." };
}
