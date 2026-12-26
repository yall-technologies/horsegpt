"use server";
import { revalidatePath } from "next/cache";
import { adminRpc } from "@core/admin/admin-rpc";
import type { FormState } from "@features/admin-support";

/** Makes every rule-book page due, so the next hourly run looks at them all. */
export async function lookAgainAction(_: FormState, f: FormData): Promise<FormState> {
  const res = await adminRpc(f, (sb, reason) => sb.rpc("admin_rule_pages_due_now", { p_reason: reason }));
  if ("error" in res) return { error: res.error };
  revalidatePath("/admin/ingestion");
  return { done: `Done. Pages newly due: ${Number(res.data)}. The next hourly run starts on them.` };
}
