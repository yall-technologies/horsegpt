import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HomeData = {
  animalUuid: string;
  title: string;
  claimed: boolean;
  claimToken: string | null;
  rows: HomeRow[];
  outboxRows: HomeRow[];
  freeTextRows: HomeRow[];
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
    rows: [],
    outboxRows: [],
    freeTextRows: [],
    edges: 0,
    error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, outbox, freeText, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name, claim_status").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("barnboss_chores").select("id, title, status, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("barnboss_outbox").select("id, payload_json, status, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("barnboss_free_text").select("id, kind, raw_label, canonical_label, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);

  const readError =
    animals.error?.message ||
    rows.error?.message ||
    outbox.error?.message ||
    freeText.error?.message ||
    edges.error?.message ||
    null;

  const firstHorse = ((animals.data ?? []) as { id: string; name: string; barn_name: string | null; claim_status?: string }[])[0];
  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.title, r.status].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const outboxRows = ((outbox.data ?? []) as { id: string; payload_json?: { note?: string } | null; status?: string | null }[]).map((r) => ({
    id: String(r.id),
    label: [r.payload_json?.note, r.status].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const freeTextRows = ((freeText.data ?? []) as Record<string, string | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.kind, r.canonical_label || r.raw_label].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = firstHorse?.id ?? "";
  return {
    animalUuid: entityId,
    title: firstHorse?.barn_name || firstHorse?.name || list[0]?.label || "Nothing filed yet",
    claimed: Boolean(firstHorse) && firstHorse?.claim_status !== "unclaimed",
    claimToken: null,
    rows: list,
    outboxRows,
    freeTextRows,
    edges: (edges.data ?? []).length,
    error: readError,
  };
}
