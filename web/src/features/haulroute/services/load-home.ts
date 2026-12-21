import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HomeData = {
  animalUuid: string; title: string; claimed: boolean; claimToken: string | null; rows: HomeRow[];
  edges: number;
};

const AX_P001 = "a0000001-0000-4000-8000-00000000a001";

export async function loadHome(): Promise<HomeData> {
  const sb = await supabaseServer();
  const [animals, rows, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name, claim_status").limit(LIST.rows),
    sb.from("haulroute_roster").select("id, feed_notes, pickup_notes").limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  const first = (animals.data ?? [])[0] as { id: string; name: string; barn_name: string | null; claim_status?: string } | undefined;
  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.feed_notes, r.pickup_notes].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  return {
    animalUuid: first?.id ?? AX_P001,
    title: first?.barn_name || first?.name || "Unclaimed horse",
    claimed: Boolean(first) && first?.claim_status !== "unclaimed",
    claimToken: null,
    rows: list,
    edges: (edges.data ?? []).length,
  };
}
