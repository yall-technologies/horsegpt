"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function runBrandCascadeAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const animal = String(form.get("animal") ?? "").trim();
  if (!animal) return;
  const sb = await supabaseServer();
  await sb.rpc("lane3_brand_cascade", { p_animal: animal });
  revalidatePath("/brands");
}
