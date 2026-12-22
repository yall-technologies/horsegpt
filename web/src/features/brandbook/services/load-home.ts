import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HomeData = {
  animalUuid: string; defaultAnimalId: string; title: string; claimed: boolean; claimToken: string | null; rows: HomeRow[];
  edges: number; error: string | null;
};

export async function loadHome(): Promise<HomeData> {
  const me = await getMe();
  const empty: HomeData = {
    animalUuid: "", defaultAnimalId: "", title: "Nothing filed yet", claimed: false, claimToken: null, rows: [], edges: 0, error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, edges] = await Promise.all([
    sb.from("animals").select("id").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("brandbook_marks").select("id, brand_label, status, animal_id, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  const readError = animals.error || rows.error || edges.error;
  if (readError) {
    return { ...empty, error: readError.message };
  }
  const firstAnimal = ((animals.data ?? []) as { id: string }[])[0];
  const marks = (rows.data ?? []) as { id: string; brand_label: string | null; status: string | null; animal_id: string | null }[];
  const list = marks.map((r) => ({
    id: String(r.id),
    label: [r.brand_label, r.status].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = list[0]?.id ?? "";
  return {
    animalUuid: entityId,
    defaultAnimalId: firstAnimal?.id ?? marks[0]?.animal_id ?? "",
    title: list[0]?.label || "Nothing filed yet",
    claimed: list.length > 0,
    claimToken: null,
    rows: list,
    edges: (edges.data ?? []).length,
    error: null,
  };
}
