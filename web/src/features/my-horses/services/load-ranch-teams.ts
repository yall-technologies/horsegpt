import "server-only";
import { getLines } from "@/lib/data/page-people";
import type { Line } from "@/lib/people";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type RanchTeam = { id: string; name: string; people: Line[] };

/** The ranch or business pages that own this horse or list it as theirs, with who works there. Empty when I'm not on that page's team. */
export async function loadRanchTeams(animalId: string): Promise<RanchTeam[]> {
  const sb = await supabaseServer();
  const [ties, home] = await Promise.all([
    loadRows<{ party_profile_id: string }>(sb.from("animal_ties").select("party_profile_id").eq("animal_id", animalId).in("role", ["owner", "co_owner"]).eq("status", "active").not("party_profile_id", "is", null)),
    loadRows<{ farm_id: string }>(sb.from("animals").select("farm_id").eq("id", animalId).not("farm_id", "is", null)),
  ]);
  const ids = [...new Set([...ties.rows.map((t) => t.party_profile_id), ...home.rows.map((a) => a.farm_id)])];
  if (!ids.length) return [];
  const pages = await loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").in("id", ids));
  const teams = await Promise.all(pages.rows.map(async (p) => ({ id: p.id, name: p.name, people: (await getLines({ kind: "profile", ref: p.id })).rows })));
  return teams.filter((t) => t.people.length > 0);
}
