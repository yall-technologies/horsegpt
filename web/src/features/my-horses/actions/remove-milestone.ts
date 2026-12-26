"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

export async function removeMilestone(form: FormData): Promise<void> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("horse_milestones").delete().eq("id", String(form.get("id") ?? "")).select("id");
  if (error || !data?.length) throw new Error("The milestone wasn't removed");
  revalidatePath("/horses", "layout");
}
