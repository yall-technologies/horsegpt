"use server";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";

/** Staff links claim the page now; another member's link asks staff, and the claim screen says so. */
export async function claimByToken(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const token = String(form.get("token") ?? "");
  const entity = String(form.get("entity") ?? "");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("lane1_claim_bridge", {
    p_entity: entity, p_inviter: null, p_intent: null, p_campaign: null, p_token: token,
  });
  if (error) console.error("[claims] link:", error.message);
  const answer = error?.message.includes("LINK_CLAIMS_FULL") ? "full" : error ? "refused" : "asked";
  if (error || !data) redirect(`/claim/${encodeURIComponent(token)}?claim=${answer}`);
  redirect("/account");
}
