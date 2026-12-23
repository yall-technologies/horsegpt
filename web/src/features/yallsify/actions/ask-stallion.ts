"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";

export async function askStallion(form: FormData): Promise<void> {
  const slug = encodeURIComponent(String(form.get("slug") ?? ""));
  const site = String(form.get("site_id") ?? "");
  const question = String(form.get("question") ?? "");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("yallsify_ask", { p_site: site, p_question: question });
  redirect(`/sites/${slug}?ask=${error ? "failed" : "sent"}`);
}
