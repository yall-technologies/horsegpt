"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const title = String(form.get("title") ?? "").trim();
  if (!title) return;
  const sb = await supabaseServer();
  await sb.from("ranchwatch_alerts").insert({ owner_id: me.userId, title });
  await sb.from("graph_edges").select("edge_uuid").limit(LIST.rows);
  revalidatePath("/");
}
