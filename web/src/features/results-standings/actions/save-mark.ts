"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { parseMoney } from "@/lib/csv-results";
import { isUuid } from "@/lib/social-core";
import { runHref, runKey } from "../domain/run-key";
import { LOST, SIGN_IN, runIn, sorry, text } from "../data/member-forms";

const CENTS = 100;
const NOTE_MAX = 500;

export async function saveMark(_: ActionResult, f: FormData): Promise<ActionResult> {
  const name = runIn(f);
  if (!name) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const typed = text(f, "fee");
  const fee = typed ? parseMoney(typed) : null;
  if (typed && !(fee !== null && fee >= 0)) return { ok: false, message: "Write the entry fee as a number, like 75 or 75.50." };
  const animal = text(f, "animal");
  const { error } = await sb.rpc("result_mark_save", {
    p_run_key: runKey(name), p_label: text(f, "label") || "Run", p_event_date: text(f, "date") || null, p_animal: isUuid(animal) ? animal : null,
    p_fee_cents: fee == null ? null : Math.round(fee * CENTS), p_note: text(f, "note", NOTE_MAX) || null,
  });
  if (error) return sorry("result mark", error);
  revalidatePath(runHref(name));
  revalidatePath("/results/season");
  return { ok: true, message: "Saved. Only you can see this." };
}
