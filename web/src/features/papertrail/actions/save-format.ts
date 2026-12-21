"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function saveFormatAction(form: FormData) {
  const me = await getMe();
  if (!me?.isAdmin) return;
  const code = String(form.get("code") ?? "").trim();
  const label = String(form.get("label") ?? "").trim();
  if (!code || !label) return;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("papertrail_save_format", { p_code: code, p_label: label, p_json: {} });
  if (error) return;
  revalidatePath("/papers");
}
