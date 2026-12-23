"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { FIELD_INPUT_PREFIX } from "@core/graph/entity-types";
import { listHorses } from "@/lib/data/care";

export type SaveResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveEntryAction(_: SaveResult | null, form: FormData): Promise<SaveResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const showId = String(form.get("showId") ?? "").trim();
  const horseUuid = String(form.get("horseUuid") ?? "").trim();
  const classLabel = String(form.get("classLabel") ?? "").trim();
  const key = String(form.get("idempotencyKey") ?? "").trim();
  if (!UUID_RE.test(showId) || !UUID_RE.test(horseUuid) || !classLabel || !key) {
    return { ok: false, message: "Pick a valid show, horse, and class." };
  }
  if (horseUuid.toLowerCase() === me.userId.toLowerCase()) {
    return { ok: false, message: "Use a horse UUID, not your own account ID." };
  }
  const horses = await listHorses();
  if (horses.failed || !horses.rows.some((h) => h.id === horseUuid)) {
    return { ok: false, message: "Pick one of your horses." };
  }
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
  const answers = [...form.entries()].filter(([name, value]) => name.startsWith(FIELD_INPUT_PREFIX) && String(value).trim());
  const saved = await Promise.all(answers.map(([name, value]) => sb.rpc("field_value_save", {
    p_entity: data.id, p_field: name.slice(FIELD_INPUT_PREFIX.length), p_value: String(value), p_reason: "new entry",
  })));
  revalidatePath("/showday");
  if (saved.some((r) => r.error)) return { ok: false, message: "Entry saved, but some extra details need another look." };
  return { ok: true, message: "Entry saved in the cart." };
}
