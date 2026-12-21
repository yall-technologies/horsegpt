"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const title = String(form.get("title") ?? "").trim();
  if (!title) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("ranchwatch_alerts").insert({ owner_id: me.userId, title });
  if (error) return;
  revalidatePath("/watch");
}
