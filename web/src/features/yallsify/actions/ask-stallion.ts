"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

export async function askStallion(form: FormData): Promise<void> {
  const site = String(form.get("site_id") ?? "");
  const question = String(form.get("question") ?? "");
  const sb = await supabaseServer();
  await sb.rpc("yallsify_ask", { p_site: site, p_question: question });
  revalidatePath("/sites");
}
