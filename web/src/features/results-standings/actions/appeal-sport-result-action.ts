"use server";
import { revalidatePath } from "next/cache";
import { appealSportResult } from "../data/sport-results";
import type { ActionResult } from "@/components/community/action-form";
import { txt, uuid } from "../domain/form-read";
import { FIELD } from "../config/limits";

export async function appealSportResultAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("id"));
  const reason = txt(f, "reason", FIELD.note);
  if (!id) return { ok: false, message: "Try again from your list." };
  if (!reason || reason.length < FIELD.minNote) return { ok: false, message: "Say why it should stand." };
  const r = await appealSportResult(id, reason);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/add-results/sports");
  return { ok: true, message: "Appeal sent. It's back in review. Each result gets one appeal." };
}
