"use server";
import { revalidatePath } from "next/cache";
import { REASON_MAX } from "@/lib/community-core";
import { appealClaim } from "@/lib/data/community";
import type { ActionResult } from "@/components/community/action-form";
import { uuid } from "../domain/claims-actions-shared";
import { APPEAL_MIN_CHARS } from "../domain/text-limits";

export async function appealAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("claim"));
  const reason = String(f.get("reason") ?? "").trim().slice(0, REASON_MAX);
  if (!id) return { ok: false, message: "That claim wasn't found." };
  if (reason.length < APPEAL_MIN_CHARS) return { ok: false, message: "Say what was missed, or what new proof you have." };
  const r = await appealClaim(id, reason);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/claims/${id}`);
  return { ok: true, message: "Appeal sent. A different reviewer will look at it." };
}
