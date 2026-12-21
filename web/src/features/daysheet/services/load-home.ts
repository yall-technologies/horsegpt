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
  voiceLogs: HomeRow[];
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
    voiceLogs: [],
    edges: 0,
    error: null,
  };
  if (!me) return empty;
  const sb = await supabaseServer();
  const [animals, rows, voices, edges] = await Promise.all([
    sb.from("animals").select("id, name, barn_name, claim_status").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("daysheet_staff_reminders").select("id, title, channel, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("daysheet_voice_logs").select("id, transcript, status, created_at").eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.rows),
    sb.from("graph_edges").select("edge_uuid").limit(LIST.rows),
  ]);

  const readError =
    animals.error?.message ||
    rows.error?.message ||
    voices.error?.message ||
    edges.error?.message ||
    null;
  const firstHorse = ((animals.data ?? []) as { id: string; name: string; barn_name: string | null; claim_status?: string }[])[0];
  const list = ((rows.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.title, r.channel].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const voiceLogs = ((voices.data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    id: String(r.id),
    label: [r.transcript, r.status].filter((v) => v !== null && v !== undefined && v !== "").join(" · "),
  }));
  const entityId = firstHorse?.id ?? "";
  return {
    animalUuid: entityId,
    title: firstHorse?.barn_name || firstHorse?.name || list[0]?.label || "Nothing filed yet",
    claimed: Boolean(firstHorse) && firstHorse?.claim_status !== "unclaimed",
    claimToken: null,
    rows: list,
    voiceLogs,
    edges: (edges.data ?? []).length,
    error: readError,
  };
}
