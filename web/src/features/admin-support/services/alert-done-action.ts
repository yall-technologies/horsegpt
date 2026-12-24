"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Marks one problem as handled. The database checks the admin again and writes the audit log. */
export async function alertDoneAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Reload the page and try again." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_ack_alert", { p_alert: id });
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/admin");
  return { done: "Done" };
}
