import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type FollowChoice = { id: string; title: string; kind: string; owner_id: string | null };

export async function loadFollowChoices(): Promise<FollowChoice[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("horsepages_listings").select("entity_uuid, title, kind, owner_id").order("title");
  return ((data ?? []) as { entity_uuid: string; title: string; kind: string; owner_id: string | null }[]).map((r) => ({
    id: r.entity_uuid, title: r.title, kind: r.kind, owner_id: r.owner_id,
  }));
}
