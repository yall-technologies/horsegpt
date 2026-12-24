import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** Names of the records this member may see. A record without a name is left out, so its ID never reaches the screen. */
export async function thingNames(uuids: readonly string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(uuids)];
  if (!wanted.length) return new Map();
  const sb = await supabaseServer();
  const { data } = await sb.from("registered_things").select("thing_uuid, label").in("thing_uuid", wanted);
  const rows = (data ?? []) as { thing_uuid: string; label: string | null }[];
  return new Map(rows.flatMap((r) => (r.label ? [[r.thing_uuid, r.label] as const] : [])));
}
