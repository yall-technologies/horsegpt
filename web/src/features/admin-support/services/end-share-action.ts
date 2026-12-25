"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "../components/reason-form";
import { endShare } from "@/lib/data/staff-shares";
import { adminReason } from "./admin-reason";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Staff take the share of a member whose account is closed or banned off a horse, with a logged reason. */
export async function endShareAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const tie = String(f.get("tie") ?? "");
  if (!UUID.test(tie)) return { error: "Reload the page and try again." };
  const saved = await endShare(tie, r.reason);
  if (!saved.ok) return { error: saved.error };
  revalidatePath("/admin/members", "layout");
  return { done: "Share taken off and logged. The horse's history keeps their name." };
}
