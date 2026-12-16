import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "./safe";
import { isE164 } from "@/lib/auth/phone";

// Backend (20261216140000_horsegpt_profiles_social.sql):
//   horsegpt.invite_preview(p_code text) -> table (status text, inviter_name text, note text, team_page text)
//   (anon may call it; every field but status is null unless the invite is usable).
// This public page shows only the inviting team page's name (team_page), never a private person's name,
// so inviter_name ("First L.") is not used. The backend does not return the address an invite is locked
// to, so the sign-up form leaves the email field open (the database still refuses a different address).
// phone: the cell number a phone invite is locked to (E.164). Needs invite_preview to return a "phone" column
// (not in the backend yet); until then it is null and the phone sign-up form leaves the number open.
export async function getInvitePreview(code: string): Promise<{ from: string | null; email: string | null; phone: string | null }> {
  const sb = await supabaseServer();
  const res = await loadRows<{ status: string | null; inviter_name: string | null; note: string | null; team_page: string | null; phone?: string | null }>(
    sb.rpc("invite_preview", { p_code: code }));
  const row = res.rows[0];
  const ok = row?.status === "ok";
  return { from: ok ? row.team_page ?? null : null, email: null, phone: ok && isE164(row.phone) ? row.phone : null };
}
