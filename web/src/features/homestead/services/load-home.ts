import { readProblem } from "@core/data/said-error";
import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HomeData = {
  animalUuid: string; title: string; claimed: boolean; claimToken: string | null; rows: HomeRow[];
  edges: number; error: string | null;
};

export async function loadHome(): Promise<HomeData> {
  const me = await getMe();
  const empty: HomeData = {
    animalUuid: "", title: "Nothing filed yet", claimed: false, claimToken: null, rows: [], edges: 0, error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [rows, edges] = await Promise.all([
    sb.from("homestead_places").select("id, place_label, status, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  const readError = rows.error || edges.error;
  if (readError) {
    return { ...empty, error: readProblem(readError) };
  }
  
  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.place_label, r.status].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = list[0]?.id ?? "";
  return {
    animalUuid: entityId,
    title: list[0]?.label || "Nothing filed yet",
    claimed: list.length > 0,
    
    claimToken: null,
    rows: list,
    edges: (edges.data ?? []).length,
    error: null,
  };
}
