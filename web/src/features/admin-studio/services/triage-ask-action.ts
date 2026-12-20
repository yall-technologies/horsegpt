"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function triageAskAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "");
  const status = String(f.get("status") ?? "");
  const reason = String(f.get("reason") ?? "").trim();
  const dup = String(f.get("dup") ?? "").trim();
  const sb = await supabaseServer();
  if (status === "declined") {
    const min = await readAuditReasonMin();
    if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  }
  if (status === "duplicate") {
    if (!UUID.test(dup) || dup === id) return { error: "Pick the existing ask this one duplicates." };
    const { data } = await sb.from("starter_asks").select("id").eq("id", dup).maybeSingle();
    if (!data) return { error: "That duplicate ask id is not an existing ask." };
  }
  const { error } = await sb.rpc("starter_triage_ask", {
    p_id: id, p_status: status, p_reason: reason || null, p_dup: status === "duplicate" ? dup : null,
  });
  if (error) return { error: "That triage didn't save. Try again." };
  revalidatePath("/admin/asks");
  revalidatePath("/studio/asks");
  return { done: "Ask updated." };
}
