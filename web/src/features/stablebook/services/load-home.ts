import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HomeData = {
  animalUuid: string; title: string; claimed: boolean; claimToken: string | null; rows: HomeRow[];
  edges: number;
};

export async function loadHome(): Promise<HomeData> {
  const me = await getMe();
  const empty = { animalUuid: "", title: "Nothing filed yet", claimed: false, claimToken: null, rows: [], edges: 0 };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name, claim_status").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("stablebook_owner_history").select("id, owner_name, animal_id, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  
  const firstHorse = ((animals.data ?? []) as { id: string; name: string; barn_name: string | null; claim_status?: string }[])[0];
  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.owner_name, r.animal_id].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = firstHorse?.id ?? list[0]?.id ?? "";
  return {
    animalUuid: entityId,
    title: firstHorse?.barn_name || firstHorse?.name || list[0]?.label || "Nothing filed yet",
    claimed: Boolean(firstHorse) && firstHorse?.claim_status !== "unclaimed",
    
    claimToken: firstHorse ? ((await sb.rpc("stablebook_owner_claim_token", { p_animal: firstHorse.id })).data as string | null) : null,
    rows: list,
    edges: (edges.data ?? []).length,
  };
}
