"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { RUNNERS_MAX } from "../config/limits";
import { runnersOf } from "../data/races";
import { GONE, RACE_NOT_LOADED, idIn, sorry, text } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

/** The finish as typed: 1 is the winner, and two horses may share a place. */
export async function saveResults(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const card = idIn(f, "card");
  if (!card) return GONE;
  const field = await runnersOf(card);
  if (field.state !== "ok") return RACE_NOT_LOADED;
  const finish: Record<string, number> = {};
  for (const e of field.rows) {
    const v = text(f, `pos-${e.id}`);
    if (!v) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > RUNNERS_MAX) return { ok: false, message: `Finish for ${e.horse_name} must be a number 1 to ${RUNNERS_MAX}.` };
    finish[e.id] = n;
  }
  if (!Object.values(finish).includes(1)) return { ok: false, message: "Enter at least the winner (1)." };
  const { sb } = await db();
  const { error } = await sb.rpc("race_card_results", { p_card: card, p_finish: finish });
  if (error) return sorry("results", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "Results saved. Picks are scored. Some points may wait until another member says the results are right." };
}
