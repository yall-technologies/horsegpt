import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { registryRows, type RegistryLoaded } from "@/lib/registry-read";
import type { SameHorseAsk } from "@/lib/same-horse-core";

// Questions for the rider named in the records: "is this the same horse?" (yalls-backend/20261224_names_16_same_horse.sql).
// A member is asked only about horses ridden by a person page they hold ("This is me").

/** The person pages this member holds, read as the member (row security shows them only their own). */
export async function riderPages(userId: string): Promise<string[]> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("registry_links").select("slug").eq("user_id", userId).eq("kind", "person").eq("status", "active");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: { slug: string }) => r.slug);
}

export async function sameHorseAsks(userId: string): Promise<RegistryLoaded<SameHorseAsk>> {
  try {
    const people = await riderPages(userId);
    if (!people.length) return { rows: [], state: "ok" };
    const r = await registryRows<SameHorseAsk>("horsegpt_entity_same_queue", { p_people: people });
    return { ...r, rows: r.rows.map((a) => ({ ...a, score: Number(a.score) || 0 })) };
  } catch (e) {
    console.error("[same-horse] list:", e instanceof Error ? e.message : e);
    return { rows: [], state: "error" };
  }
}
