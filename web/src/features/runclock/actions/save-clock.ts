"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { listHorses } from "@/lib/data/care";

export type ClockResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveClockAction(_: ClockResult | null, form: FormData): Promise<ClockResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const practice = Number(form.get("practiceMs") ?? 0);
  const splitRaw = String(form.get("splitMs") ?? "").trim();
  const split = splitRaw ? Number(splitRaw) : 0;
  const horse = String(form.get("horseUuid") ?? "").trim() || null;
  if (!Number.isInteger(practice) || practice <= 0) {
    return { ok: false, message: "Enter a whole practice time in milliseconds." };
  }
  if (splitRaw && (!Number.isInteger(split) || split <= 0)) {
    return { ok: false, message: "Split time must be a positive whole number in milliseconds." };
  }
  if (horse) {
    if (!UUID_RE.test(horse) || horse.toLowerCase() === me.userId.toLowerCase()) {
      return { ok: false, message: "Use a valid horse UUID." };
    }
    const horses = await listHorses();
    if (horses.state === "error" || !horses.rows.some((h) => h.id === horse)) {
      return { ok: false, message: "Pick one of your horses." };
    }
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_run_clocks").insert({
    rider_id: me.userId, horse_uuid: horse, practice_ms: practice, split_ms: split > 0 ? split : null, status: "saved",
  });
  if (error) return { ok: false, message: "The run didn't save. Try again." };
  revalidatePath("/clock");
  return { ok: true, message: "Practice run saved." };
}
