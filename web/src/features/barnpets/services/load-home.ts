import { readProblem } from "@core/data/said-error";
import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HorseOption = { id: string; label: string };
export type HomeData = {
  animalUuid: string; defaultAnimalId: string; horses: HorseOption[]; title: string; claimed: boolean; claimToken: string | null; rows: HomeRow[];
  edges: number; error: string | null;
};

export async function loadHome(): Promise<HomeData> {
  const me = await getMe();
  const empty: HomeData = {
    animalUuid: "", defaultAnimalId: "", horses: [], title: "Nothing filed yet", claimed: false, claimToken: null, rows: [], edges: 0, error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("barnpets_animals").select("id, pet_kind, animal_id, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  const readError = animals.error || rows.error || edges.error;
  if (readError) {
    return { ...empty, error: readProblem(readError) };
  }
  const animalRows = (animals.data ?? []) as { id: string; name: string | null; barn_name: string | null }[];
  const horses: HorseOption[] = animalRows.map((h) => ({
    id: h.id,
    label: h.barn_name && h.name && h.barn_name !== h.name ? `${h.barn_name} (${h.name})` : h.barn_name || h.name || "Unnamed horse",
  }));
  const horseNames = new Map(horses.map((h) => [h.id, h.label]));
  const firstAnimal = animalRows[0];
  const pets = (rows.data ?? []) as { id: string; pet_kind: string | null; animal_id: string | null }[];
  const list = pets.map((r) => ({
    id: String(r.id),
    label: [r.pet_kind, r.animal_id ? horseNames.get(r.animal_id) ?? r.animal_id : null].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = pets[0]?.animal_id ?? "";
  return {
    animalUuid: entityId,
    defaultAnimalId: firstAnimal?.id ?? pets[0]?.animal_id ?? "",
    horses,
    title: list[0]?.label || "Nothing filed yet",
    claimed: list.length > 0,
    claimToken: null,
    rows: list,
    edges: (edges.data ?? []).length,
    error: null,
  };
}
