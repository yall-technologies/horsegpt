"use server";
import { revalidatePath } from "next/cache";
import { REASON_MAX } from "@/lib/community-core";
import { appealClaim, withdrawClaim } from "@/lib/data/community";
import type { ActionResult } from "@/components/community/action-form";

const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);

export async function withdrawAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("claim"));
  if (!id) return { ok: false, message: "That claim wasn't found." };
  const r = await withdrawClaim(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/claims");
  revalidatePath(`/claims/${id}`);
  return { ok: true, message: "Withdrawn. The record stays as it was." };
}

export async function appealAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("claim"));
  const reason = String(f.get("reason") ?? "").trim().slice(0, REASON_MAX);
  if (!id) return { ok: false, message: "That claim wasn't found." };
  if (reason.length < 10) return { ok: false, message: "Say what was missed, or what new proof you have." };
  const r = await appealClaim(id, reason);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/claims/${id}`);
  return { ok: true, message: "Appeal sent. A different reviewer will look at it." };
}
