"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, idIn, sorry } from "../data/said";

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
