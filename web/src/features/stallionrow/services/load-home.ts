import { readProblem } from "@core/data/said-error";
import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HorseOption = { id: string; label: string };
export type HomeData = {
  animalUuid: string;
  horses: HorseOption[];
  title: string;
  claimed: boolean;
  claimToken: string | null;
  rows: HomeRow[];
  edges: number;
  error: string | null;
};

export async function loadHome(): Promise<HomeData> {
  const me = await getMe();
  const empty: HomeData = {
    animalUuid: "",
    horses: [],
    title: "Nothing filed yet",
    claimed: false,
    claimToken: null,
    rows: [],
    edges: 0,
    error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name, claim_status").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("stallionrow_tanks").select("id, tank_label, straw_count, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  const readError = readProblem(animals.error, rows.error, edges.error);
  const animalRows = (animals.data ?? []) as { id: string; name: string | null; barn_name: string | null; claim_status?: string }[];
  const horses: HorseOption[] = animalRows.map((h) => ({
    id: h.id,
    label: h.barn_name && h.name && h.barn_name !== h.name ? `${h.barn_name} (${h.name})` : h.barn_name || h.name || "Unnamed horse",
  }));
  const firstHorse = animalRows[0];
  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.tank_label, r.straw_count].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = firstHorse?.id ?? "";
  return {
    animalUuid: entityId,
    horses,
    title: firstHorse?.barn_name || firstHorse?.name || list[0]?.label || "Nothing filed yet",
    claimed: Boolean(firstHorse) && firstHorse?.claim_status !== "unclaimed",
    claimToken: null,
    rows: list,
    edges: (edges.data ?? []).length,
    error: readError,
  };
}
