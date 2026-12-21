"use server";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function claimByToken(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const token = String(form.get("token") ?? "");
  const entity = String(form.get("entity") ?? "");
  const sb = await supabaseServer();
  await sb.rpc("lane1_claim_bridge", {
    p_entity: entity, p_inviter: null, p_intent: "friend_invite", p_campaign: null, p_token: token,
  });
  redirect("/account");
}
