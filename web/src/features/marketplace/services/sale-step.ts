import "server-only";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { saleRefusal, type SaleDone } from "../domain/order-release";

const FAILED = "That didn't save. Check your signal and try again.";

// One step on a sale: the database decides, and its refusal is worded for the member.
export async function saleStep(fn: string, args: Record<string, unknown>, done: string): Promise<SaleDone> {
  if (!(await getMe())) return { ok: false, message: "Sign in again first." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc(fn, args);
  if (error) return { ok: false, message: saleRefusal(error.message) ?? FAILED };
  for (const path of ["/market/mine", "/market/desk"]) revalidatePath(path);
  revalidatePath("/market/deals/[id]", "page");
  return { ok: true, message: done };
}
