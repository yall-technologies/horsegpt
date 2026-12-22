"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type PickResult = { ok: true; message: string } | { ok: false; message: string };

export async function savePickAction(_: PickResult | null, form: FormData): Promise<PickResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const race = String(form.get("raceLabel") ?? "").trim();
  const pick = String(form.get("pickLabel") ?? "").trim();
  const points = Number(form.get("points") ?? 0);
  if (!race || !pick || !Number.isInteger(points) || points < 0) {
    return { ok: false, message: "Add a race, a pick, and non-negative whole points." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_post_cards").insert({
    member_id: me.userId, race_label: race, pick_label: pick, points, bet_kind: "none", status: "open",
  });
  if (error) return { ok: false, message: "The pick didn't save. Try again." };
  revalidatePath("/racing/posttime");
  return { ok: true, message: "Pick saved." };
}
