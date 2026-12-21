import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HomeData = {
  animalUuid: string;
  title: string;
  claimed: boolean;
  claimToken: string | null;
  sire: string | null;
  dam: string | null;
  rows: HomeRow[];
  edges: number;
  error: string | null;
};

export async function loadHome(): Promise<HomeData> {
  const me = await getMe();
  const empty: HomeData = {
    animalUuid: "",
    title: "Nothing filed yet",
    claimed: false,
    claimToken: null,
    sire: null,
    dam: null,
    rows: [],
    edges: 0,
    error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name, sire, dam, claim_status").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("stablebook_owner_history").select("id, owner_name, animal_id, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);

  const firstHorse = ((animals.data ?? []) as {
    id: string;
    name: string;
    barn_name: string | null;
    sire: string | null;
    dam: string | null;
    claim_status?: string;
  }[])[0];
  const claimTokenRes = firstHorse
    ? await sb.rpc("stablebook_owner_claim_token", { p_animal: firstHorse.id })
    : null;
  const readError =
    animals.error?.message ||
    rows.error?.message ||
    edges.error?.message ||
    claimTokenRes?.error?.message ||
    null;

  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.owner_name, r.animal_id].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = firstHorse?.id ?? "";
  return {
    animalUuid: entityId,
    title: firstHorse?.barn_name || firstHorse?.name || list[0]?.label || "Nothing filed yet",
    claimed: Boolean(firstHorse) && firstHorse?.claim_status !== "unclaimed",
    claimToken: (claimTokenRes?.data as string | null) ?? null,
    sire: firstHorse?.sire?.trim() || null,
    dam: firstHorse?.dam?.trim() || null,
    rows: list,
    edges: (edges.data ?? []).length,
    error: readError,
  };
}
