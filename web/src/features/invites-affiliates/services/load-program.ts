import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { InviteProgram } from "../domain/invite-program";

export async function loadProgram(): Promise<InviteProgram | null> {
  const sb = await supabaseServer();
  return (await loadRows<InviteProgram>(sb.rpc("my_invite_program"))).rows[0] ?? null;
}
