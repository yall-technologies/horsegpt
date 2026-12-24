import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type NamedThing = { name: string; type: string };
type ThingRow = { thing_uuid: string; label: string | null; entity_type: string };

/** The records this member may see, by name. A page's own title is used when the register has none. Nameless ones are
 * left out, so an ID never reaches the screen. */
export async function namedThings(uuids: readonly string[]): Promise<Map<string, NamedThing>> {
  const wanted = [...new Set(uuids)];
  if (!wanted.length) return new Map();
  const sb = await supabaseServer();
  const [{ data: things }, { data: pages }] = await Promise.all([
    sb.from("registered_things").select("thing_uuid, label, entity_type").in("thing_uuid", wanted),
    sb.from("horsepages_listings").select("entity_uuid, title").in("entity_uuid", wanted),
  ]);
  const titles = new Map(((pages ?? []) as { entity_uuid: string; title: string }[]).map((p) => [p.entity_uuid, p.title]));
  return new Map(((things ?? []) as ThingRow[]).flatMap((t) => {
    const name = t.label || titles.get(t.thing_uuid);
    return name ? [[t.thing_uuid, { name, type: t.entity_type }] as const] : [];
  }));
}
