"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { HORSE_MAX, PERSON_MAX } from "../config/limits";
import { cleanOdds } from "../domain/race-csv";
import { GONE, idIn, sorry, text } from "./said";

export async function addRunner(_: ActionResult, f: FormData): Promise<ActionResult> {
  const card = idIn(f, "card"), programNo = text(f, "programNo").toUpperCase(), horse = text(f, "horse", HORSE_MAX), ml = text(f, "ml");
  if (!card) return GONE;
  if (!/^[0-9]{1,2}[A-Z]?$/.test(programNo)) return { ok: false, message: "Program number is like 1, 2 or 1A." };
  if (!horse) return { ok: false, message: "Type the horse's name." };
  if (ml && !cleanOdds(ml)) return { ok: false, message: "Morning line is written like 5-2, or leave it empty." };
  const { sb } = await db();
  const { error } = await sb.from("race_entries").insert({ card_id: card, program_no: programNo, horse_name: horse, jockey: text(f, "jockey", PERSON_MAX) || null, trainer: text(f, "trainer", PERSON_MAX) || null, morning_line: cleanOdds(ml) });
  if (error) return sorry("add horse", error);
  revalidatePath(`/race-picks/${card}`);
  return { ok: true, message: `Added ${programNo}, ${horse}.` };
}

/** Scratch a horse or put it back. */
export async function scratchRunner(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = idIn(f, "entry"), card = idIn(f, "card"), on = f.get("on") === "1";
  if (!id || !card) return GONE;
  const { sb } = await db();
  const { data, error } = await sb.from("race_entries").update({ scratched: on }).eq("id", id).select("id");
  if (error) return sorry("scratch", error);
  if (!data?.length) return { ok: false, message: "That isn't yours to change." };
  revalidatePath(`/race-picks/${card}`);
  return { ok: true, message: on ? "Marked scratched." : "Back in the race." };
}

export async function removeRunner(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = idIn(f, "entry"), card = idIn(f, "card");
  if (!id || !card) return GONE;
  const { sb } = await db();
  const { error } = await sb.from("race_entries").delete().eq("id", id);
  if (error) return sorry("remove horse", error);
  revalidatePath(`/race-picks/${card}`);
  return { ok: true, message: "Taken out." };
}
