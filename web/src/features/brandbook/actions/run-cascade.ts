"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BrandCascadeResult = { ok: boolean; error?: string };

export async function runBrandCascadeAction(form: FormData): Promise<BrandCascadeResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to run a brand inspection cascade." };
  const animal = String(form.get("animal") ?? "").trim();
  if (!UUID_RE.test(animal) || animal === me.userId) {
    return { ok: false, error: "Enter a valid horse UUID." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("lane3_brand_cascade", { p_animal: animal });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/brands");
  return { ok: true };
}
