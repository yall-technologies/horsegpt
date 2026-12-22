"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { listHorses } from "@/lib/data/care";

export type DrillResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveDrillAction(_: DrillResult | null, form: FormData): Promise<DrillResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const horse = String(form.get("horseUuid") ?? "").trim();
  const drill = String(form.get("drillLabel") ?? "").trim();
  const minutes = Number(form.get("minutes") ?? 0);
  if (!UUID_RE.test(horse) || !drill || !Number.isInteger(minutes) || minutes <= 0) {
    return { ok: false, message: "Add a valid horse, drill, and whole minutes." };
  }
  if (horse.toLowerCase() === me.userId.toLowerCase()) {
    return { ok: false, message: "Use a horse UUID, not your own account ID." };
  }
  const horses = await listHorses();
  if (horses.state === "error" || !horses.rows.some((h) => h.id === horse)) {
    return { ok: false, message: "Pick one of your horses." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_ride_logs").insert({
    rider_id: me.userId, horse_uuid: horse, drill_label: drill, minutes, status: "logged",
  });
  if (error) return { ok: false, message: "The drill didn't save. Try again." };
  revalidatePath("/ride/drills");
  return { ok: true, message: "Drill saved." };
}
