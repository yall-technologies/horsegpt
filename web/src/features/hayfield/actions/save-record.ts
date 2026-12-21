"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const lot_label = String(form.get("lot_label") ?? "").trim();
  if (!lot_label) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("hayfield_lots").insert({ owner_id: me.userId, lot_label });
  if (error) return;
  revalidatePath("/hay");
}
