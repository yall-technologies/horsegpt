"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveResult = { ok: true; message: string } | { ok: false; message: string };

export async function saveEntryAction(_: SaveResult | null, form: FormData): Promise<SaveResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const showId = String(form.get("showId") ?? "");
  const horseUuid = String(form.get("horseUuid") ?? "");
  const classLabel = String(form.get("classLabel") ?? "").trim();
  const key = String(form.get("idempotencyKey") ?? "").trim();
  if (!showId || !horseUuid || !classLabel || !key) return { ok: false, message: "Pick a show, horse, and class." };
  const sb = await supabaseServer();
  const cogginsCheck = await sb.rpc("lane2_coggins_ready", { p_horse: horseUuid });
  const cogginsStatus = !cogginsCheck.error && Boolean(cogginsCheck.data) ? "attached" : "missing";
  const { data, error } = await sb.from("lane2_entries").insert({
    show_id: showId, rider_id: me.userId, horse_uuid: horseUuid, class_label: classLabel,
    sidepot: String(form.get("sidepot") ?? "") || null,
    stall_label: String(form.get("stall") ?? "") || null,
    rv_spot: String(form.get("rv") ?? "") || null,
    idempotency_key: key, status: "cart",
  }).select("id").maybeSingle();
  if (error || !data) return { ok: false, message: "That entry didn't save. Try again." };
  const { error: paperError } = await sb.from("lane2_cart_papers").insert([
    { entry_id: data.id, rider_id: me.userId, paper_kind: "coggins", status: cogginsStatus },
    { entry_id: data.id, rider_id: me.userId, paper_kind: "waiver", status: "missing" },
  ]);
  if (paperError) return { ok: false, message: "Entry saved, but cart papers failed to record. Retry." };
  revalidatePath("/showday");
  return { ok: true, message: "Entry saved in the cart." };
}
