"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export async function resolveReport(form: FormData) {
  const id = String(form.get("id") ?? "");
  const action = String(form.get("action") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["hide", "no_action"].includes(action)) return;
  const sb = await supabaseServer();
  await sb.rpc("admin_resolve_report", { p_report: id, p_action: action, p_note: note || null });
  revalidatePath("/admin/reports");
}
