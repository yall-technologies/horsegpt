"use server";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function claimAfterOtp() {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const sb = await supabaseServer();
  await sb.rpc("claim_match_after_otp", { p_phone: me.phone ?? "", p_name: `${me.firstName} ${me.lastName}`, p_handle: me.handle ?? "" });
  redirect("/setup/claim");
}
