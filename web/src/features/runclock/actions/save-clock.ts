"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type ClockResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveClockAction(_: ClockResult | null, form: FormData): Promise<ClockResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const practice = Number(form.get("practiceMs") ?? 0);
  const split = Number(form.get("splitMs") ?? 0);
  const horseRaw = String(form.get("horseUuid") ?? "").trim();
  const horse = horseRaw || null;
  if (!Number.isFinite(practice) || practice <= 0 || !Number.isFinite(split) || split < 0) {
    return { ok: false, message: "Enter a valid practice time in milliseconds." };
  }
  if (horse && (!UUID_RE.test(horse) || horse.toLowerCase() === me.userId.toLowerCase())) {
    return { ok: false, message: "Use a valid horse UUID, not your own account ID." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_run_clocks").insert({
    rider_id: me.userId, horse_uuid: horse, practice_ms: practice, split_ms: split > 0 ? split : null, status: "saved",
  });
  if (error) return { ok: false, message: "The run didn't save. Try again." };
  revalidatePath("/clock");
  return { ok: true, message: "Practice run saved." };
}
