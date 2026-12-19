import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

// Groups I own or run (horsegpt.my_groups): what I may add to a community.
export type Named = { id: string; name: string };

export async function groupsIRun(): Promise<Named[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; name: string; my_role: string }>(sb.rpc("my_groups"));
  return r.rows.filter((g) => g.my_role === "owner" || g.my_role === "admin").map((g) => ({ id: g.id, name: g.name }));
}
