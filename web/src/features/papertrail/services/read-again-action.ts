"use server";
import { revalidatePath } from "next/cache";
import { adminRpc } from "@core/admin/admin-rpc";
import type { FormState } from "@features/admin-support";

/** Puts one stuck paper back in line for the reader. */
export async function readAgainAction(_: FormState, f: FormData): Promise<FormState> {
  const res = await adminRpc(f, (sb, reason) => sb.rpc("admin_paper_read_again", { p_job: String(f.get("job") ?? ""), p_reason: reason }));
  if ("error" in res) return { error: res.error };
  if (res.data !== true) return { error: "That paper is no longer stuck. Reload the page." };
  revalidatePath("/admin/papers");
  return { done: "Back in line." };
}
