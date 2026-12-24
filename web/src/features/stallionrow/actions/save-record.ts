"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a tank record." };
  const stallion_id = String(form.get("stallion_id") ?? "").trim();
  const tank_label = String(form.get("tank_label") ?? "").trim();
  const rawCount = String(form.get("straw_count") ?? "").trim();
  if (!tank_label || !UUID_RE.test(stallion_id) || stallion_id === me.userId) {
    return { ok: false, error: "Enter a valid stallion UUID and tank label." };
  }
  const parsed = rawCount ? Number(rawCount) : 0;
  const straw_count = Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : 0;
  const sb = await supabaseServer();
  const { data: owned, error: ownErr } = await sb.from("animals").select("id").eq("id", stallion_id).eq("owner_id", me.userId).maybeSingle();
  if (ownErr) return { ok: false, error: saidError(ownErr) };
  if (!owned) return { ok: false, error: "Stallion not found on your account." };
  const { error } = await sb.from("stallionrow_tanks").insert({ owner_id: me.userId, stallion_id, tank_label, straw_count });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/breeding/row");
  return { ok: true };
}
