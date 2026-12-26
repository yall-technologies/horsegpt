"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { ActionResult } from "@/components/community/action-form";
import { isAdminNow } from "../server/admin";
import { isSettledHow } from "../domain/dispute-how";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Closes one ownership dispute and says what decided it. The database checks admin again, and the horse's history keeps it. */
export async function settleDisputeAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await isAdminNow())) return { ok: false, message: "Only an admin can settle a dispute." };
  const id = String(f.get("dispute") ?? "");
  const how = String(f.get("how") ?? "");
  if (!UUID.test(id) || !isSettledHow(how)) return { ok: false, message: "Pick what decided it." };
  const { error } = await (await supabaseServer()).rpc("admin_dispute_settle", { p_dispute: id, p_how: how });
  if (error) return { ok: false, message: error.message.includes("HG_NOT_OPEN") ? "This one was already settled. Reload the list." : "That didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Settled. The horse's people can be changed again." };
}
