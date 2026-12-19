"use server";
import { revalidatePath } from "next/cache";
import { withdrawClaim } from "@/lib/data/community";
import type { ActionResult } from "@/components/community/action-form";
import { uuid } from "../domain/claims-actions-shared";

export async function withdrawAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("claim"));
  if (!id) return { ok: false, message: "That claim wasn't found." };
  const r = await withdrawClaim(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/claims");
  revalidatePath(`/claims/${id}`);
  return { ok: true, message: "Withdrawn. The record stays as it was." };
}
