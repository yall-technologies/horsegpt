"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const item_label = String(form.get("item_label") ?? "").trim();
  if (!item_label) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("barnkit_items").insert({ owner_id: me.userId, item_label });
  if (error) return;
  revalidatePath("/kit");
}
