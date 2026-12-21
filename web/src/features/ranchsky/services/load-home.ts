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
  const [rows, places, edges] = await Promise.all([
    sb.from("ranchsky_notes").select("id, note, barn_label, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("homestead_places").select("id, place_label").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  
  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.note, r.barn_label].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const place = ((places.data ?? []) as { id: string; place_label: string | null }[])[0];
  const entityId = place?.id ?? "";
  return {
    animalUuid: entityId,
    title: list[0]?.label || "Nothing filed yet",
    claimed: list.length > 0,
    
    claimToken: null,
    rows: list,
    edges: (edges.data ?? []).length,
  };
}
