import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

/** The businesses picked for a request, by name. Ones this member can't see drop out. */
export async function askFor(ids: string[]): Promise<{ id: string; name: string; service_kind: string | null }[]> {
  if (!ids.length) return [];
  const sb = await supabaseServer();
  return (await loadRows<{ id: string; name: string; service_kind: string | null }>(sb.from("profiles").select("id,name,service_kind").in("id", ids))).rows;
}
