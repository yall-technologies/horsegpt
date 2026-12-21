"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function recordOwnerAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal = String(form.get("animal") ?? "").trim();
  const name = String(form.get("owner") ?? "").trim();
  if (!animal || !name) return;
  const sb = await supabaseServer();
  await sb.rpc("stablebook_record_owner", {
    p_animal: animal, p_owner_name: name, p_started: null, p_source: "papers",
  });
  revalidatePath("/horses");
}
