import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { resolveSmartLink } from "./resolve-smart-link";

/** Can this invite still be used to join? Looks without counting it as opened. */
export async function inviteWorks(code: string): Promise<boolean> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("invite_status", { p_code: code });
  return data === "ok" || (await resolveSmartLink(code))?.status === "ok";
}
