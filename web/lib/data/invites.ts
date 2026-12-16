import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "./safe";

// NEW (backend thread): horsegpt.invite_preview(p_code text) -> {from_name text, email text}
// from_name: the inviting business/farm page name only (never a private person's name on this public page).
// email: the address the invite is locked to, so the sign-up form can show it read-only.
export async function getInvitePreview(code: string): Promise<{ from: string | null; email: string | null }> {
  const sb = await supabaseServer();
  const res = await loadRows<{ from_name: string | null; email: string | null }>(sb.rpc("invite_preview", { p_code: code }));
  const row = res.rows[0];
  return { from: row?.from_name ?? null, email: row?.email ?? null };
}
