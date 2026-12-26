import "server-only";
import type { supabaseServer } from "@core/supabase/server";
import { normName } from "@/lib/breeding/inbreeding";

type Session = Awaited<ReturnType<typeof supabaseServer>>;

/** A sire or dam typed over by hand is a different horse: the old record link comes off so the pedigree follows the new name. */
export async function matchParents(sb: Session, id: string, typed: { sire?: string | null; dam?: string | null }): Promise<void> {
  const { data } = await sb.from("animal_parentage").select("side,parent_name").eq("animal_id", id).in("side", ["sire", "dam"]);
  await Promise.all(((data ?? []) as { side: "sire" | "dam"; parent_name: string | null }[]).filter((t) => typed[t.side] !== undefined && normName(t.parent_name) !== normName(typed[t.side] ?? null)).map((t) => {
    const name = typed[t.side];
    const row = sb.from("animal_parentage");
    return (name ? row.update({ parent_name: name, parent_animal_id: null, parent_registry_id: null, source: "user", source_ref: null }) : row.delete()).eq("animal_id", id).eq("side", t.side);
  }));
}
