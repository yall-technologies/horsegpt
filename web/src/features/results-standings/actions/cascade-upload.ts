"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { listHorses } from "@/lib/data/care";

export type CascadeResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function cascadeUploadAction(_: CascadeResult | null, form: FormData): Promise<CascadeResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const horse = String(form.get("horseUuid") ?? "").trim();
  const title = String(form.get("showTitle") ?? "").trim();
  const producer = String(form.get("producerLabel") ?? "").trim();
  const resultOn = String(form.get("resultOn") ?? "").trim();
  const place = Number(form.get("place") ?? 0);
  const money = Number(form.get("moneyCents") ?? 0);
  const round = String(form.get("roundLabel") ?? "");
  if (!UUID_RE.test(horse) || !title || !producer || !resultOn || !Number.isInteger(place) || place <= 0 || !Number.isInteger(money) || money < 0) {
    return { ok: false, message: "Add a valid horse, show, producer, date, place, and non-negative money." };
  }
  if (horse.toLowerCase() === me.userId.toLowerCase()) {
    return { ok: false, message: "Use a horse UUID, not your own account ID." };
  }
  const horses = await listHorses();
  if (horses.state === "error" || !horses.rows.some((h) => h.id === horse)) {
    return { ok: false, message: "Pick one of your horses." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("lane2_equistat_cascade", {
    p_member: me.userId, p_horse: horse, p_show_title: title, p_producer_label: producer,
    p_result_on: resultOn, p_place: place, p_money_cents: money, p_round: round,
  });
  if (error) return { ok: false, message: "The Equi-Stat upload didn't cascade. Try again." };
  revalidatePath("/statbook");
  return { ok: true, message: "Upload cascaded." };
}
