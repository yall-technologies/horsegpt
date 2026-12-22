"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const PARCEL_KINDS = new Set(["ranch", "pasture", "arena"]);

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a parcel." };
  const parcel_label = String(form.get("parcel_label") ?? "").trim();
  const kind = String(form.get("kind") ?? "").trim().toLowerCase();
  if (!parcel_label || !PARCEL_KINDS.has(kind)) {
    return { ok: false, error: "Enter a parcel label and valid kind." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("acrebook_parcels").insert({ owner_id: me.userId, parcel_label, kind });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/acres");
  return { ok: true };
}
