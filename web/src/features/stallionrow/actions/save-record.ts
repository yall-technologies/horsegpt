"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const stallion_id = String(form.get("stallion_id") ?? "").trim();
  const tank_label = String(form.get("tank_label") ?? "").trim();
  const rawCount = String(form.get("straw_count") ?? "").trim();
  if (!tank_label || !UUID_RE.test(stallion_id) || stallion_id === me.userId) return;
  const parsed = rawCount ? Number(rawCount) : 0;
  const straw_count = Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : 0;
  const sb = await supabaseServer();
  const { data: owned } = await sb.from("animals").select("id").eq("id", stallion_id).eq("owner_id", me.userId).maybeSingle();
  if (!owned) return;
  const { error } = await sb.from("stallionrow_tanks").insert({ owner_id: me.userId, stallion_id, tank_label, straw_count });
  if (error) return;
  revalidatePath("/breeding/row");
}
