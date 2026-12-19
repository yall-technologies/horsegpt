"use server";
import { revalidatePath } from "next/cache";
import { disputeSportResult } from "../data/sport-results";
import { isHttpUrl } from "../domain/sport-results-core";
import type { ActionResult } from "@/components/community/action-form";
import { txt, uuid } from "../domain/form-read";
import { FIELD } from "../config/limits";

export async function disputeSportResultAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("id"));
  const reason = txt(f, "reason", FIELD.note), evidence = txt(f, "evidence", FIELD.link);
  if (!id) return { ok: false, message: "Try again from the results list." };
  if (!reason || reason.length < FIELD.minNote) return { ok: false, message: "Say what's wrong. A short note is enough." };
  if (evidence && !isHttpUrl(evidence)) return { ok: false, message: "The proof link should start with https://" };
  const r = await disputeSportResult(id, reason, evidence);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/add-results/sports");
  return { ok: true, message: "Sent. The result is marked Disputed and goes back to a reviewer." };
}
