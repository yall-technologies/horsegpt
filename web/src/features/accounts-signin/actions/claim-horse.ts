"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function claimHorse(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) return;
  const animal = String(form.get("animal_id") ?? "");
  const barn = String(form.get("barn_name") ?? "");
  const token = String(form.get("token") ?? "") || null;
  const sb = await supabaseServer();
  await sb.rpc("lane1_claim_horse", { p_animal: animal, p_barn_name: barn, p_token: token });
  revalidatePath("/setup/claim");
}
