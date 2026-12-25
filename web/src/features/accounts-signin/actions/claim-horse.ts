"use server";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";

/** Claims one matched horse and goes back to the claim screen, which says what happened. */
export async function claimHorse(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("lane1_claim_horse", {
    p_animal: String(form.get("animal_id") ?? ""),
    p_barn_name: String(form.get("barn_name") ?? ""),
    p_token: String(form.get("token") ?? "") || null,
  });
  if (error) console.error("[claims] setup horse:", error.message);
  const answer = error?.message.includes("LINK_CLAIMS_FULL") ? "full" : error ? "failed" : data;
  redirect(`/setup/claim?claim=${answer}`);
}
