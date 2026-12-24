import { readProblem } from "@core/data/said-error";
import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HorseOption = { id: string; label: string };
export type FarmExportRow = { registered_name: string; barn_name: string; sire: string; dam: string };
export type HomeData = {
  animalUuid: string;
  horses: HorseOption[];
  title: string;
  claimed: boolean;
  claimToken: string | null;
  rows: HomeRow[];
  farmRows: FarmExportRow[];
  existingFields: Record<string, string>;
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
    farmRows: [],
    existingFields: {},
    edges: 0,
    error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name, sire, dam, claim_status").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("papertrail_upload_fields").select("id, field_key, quote, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);
  const readError = readProblem(animals.error, rows.error, edges.error);
  const animalRows = (animals.data ?? []) as {
    id: string; name: string | null; barn_name: string | null; sire: string | null; dam: string | null; claim_status?: string;
  }[];
  const horses: HorseOption[] = animalRows.map((h) => ({
    id: h.id,
    label: h.barn_name && h.name && h.barn_name !== h.name ? `${h.barn_name} (${h.name})` : h.barn_name || h.name || "Unnamed horse",
  }));
  const firstHorse = animalRows[0];
  const rawFields = (rows.data ?? []) as { id: string; field_key: string | null; quote: string | null }[];
  const existingFields: Record<string, string> = {};
  for (const r of rawFields) {
    if (r.field_key && r.quote && !existingFields[r.field_key]) existingFields[r.field_key] = r.quote;
  }
  const list = rawFields.map((r) => ({
    id: String(r.id),
    label: [r.field_key, r.quote].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const farmRows: FarmExportRow[] = animalRows.map((h) => ({
    registered_name: h.name ?? "",
    barn_name: h.barn_name ?? "",
    sire: h.sire ?? "",
    dam: h.dam ?? "",
  }));
  const entityId = firstHorse?.id ?? "";
  return {
    animalUuid: entityId,
    horses,
    title: firstHorse?.barn_name || firstHorse?.name || list[0]?.label || "Nothing filed yet",
    claimed: Boolean(firstHorse) && firstHorse?.claim_status !== "unclaimed",
    claimToken: null,
    rows: list,
    farmRows,
    existingFields,
    edges: (edges.data ?? []).length,
    error: readError,
  };
}
