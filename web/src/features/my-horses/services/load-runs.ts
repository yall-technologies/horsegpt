import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { Run } from "../domain/story";

export type RunLine = Run & { id: string; event: string; text: string };
type Row = { id: string; place: number | null; money_cents: number | null; time_text: string | null; score: number | null; no_time_code: string | null; created_at: string;
  events: { name: string; starts_on: string | null } | null; classes: { name: string } | null };

/** Results saved on this horse, with what the story and the season totals need. */
export async function loadRuns(animalId: string): Promise<Loaded<RunLine>> {
  const sb = await supabaseServer();
  const r = await loadRows<Row>(sb.from("results").select("id,place,money_cents,time_text,score,no_time_code,created_at,events(name,starts_on),classes(name)").eq("animal_id", animalId)
    .order("created_at", { ascending: false }).limit(LIST.milestones));
  return { ...r, rows: r.rows.map((x) => ({ id: x.id, day: x.events?.starts_on ?? null, place: x.place, cents: x.money_cents, event: x.events?.name ?? "Event",
    text: [x.classes?.name, x.place ? `Place ${x.place}` : null, x.time_text ?? x.no_time_code ?? x.score].filter(Boolean).join(" · ") })) };
}
