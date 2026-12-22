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
    sb.from("barnpets_animals").select("id, pet_kind, animal_id, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  const readError = animals.error || rows.error || edges.error;
  if (readError) {
    return { ...empty, error: readError.message };
  }
  const firstAnimal = ((animals.data ?? []) as { id: string }[])[0];
  const pets = (rows.data ?? []) as { id: string; pet_kind: string | null; animal_id: string | null }[];
  const list = pets.map((r) => ({
    id: String(r.id),
    label: [r.pet_kind, r.animal_id].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = pets[0]?.animal_id ?? "";
  return {
    animalUuid: entityId,
    defaultAnimalId: firstAnimal?.id ?? pets[0]?.animal_id ?? "",
    title: list[0]?.label || "Nothing filed yet",
    claimed: list.length > 0,
    claimToken: null,
    rows: list,
    edges: (edges.data ?? []).length,
    error: null,
  };
}
