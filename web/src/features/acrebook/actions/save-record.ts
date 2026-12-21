"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const PARCEL_KINDS = new Set(["ranch", "pasture", "arena"]);

export async function saveRecordAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const parcel_label = String(form.get("parcel_label") ?? "").trim();
  const kind = String(form.get("kind") ?? "").trim().toLowerCase();
  if (!parcel_label || !PARCEL_KINDS.has(kind)) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("acrebook_parcels").insert({ owner_id: me.userId, parcel_label, kind });
  if (error) return;
  revalidatePath("/acres");
}
