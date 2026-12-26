import "server-only";
import { horseLine } from "@/components/horses/horse-card";
import { registrySearch } from "@/lib/data/breeding";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { recordMatch, type Known, type RecordHit } from "../domain/record-match";

type Answer = { record_id: string; is_same: boolean };
export type RecordHits = { tied: string | null; hits: RecordHit[]; problem: string | null };

/** The registry record tied to this horse, or the ones to ask about: sure enough for Admin, and not already answered no. */
export async function loadRecordHits(animalId: string, horse: Known, least: number): Promise<RecordHits> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("animals").select("registry_ref").eq("id", animalId).maybeSingle();
  if (error) return { tied: null, hits: [], problem: "Registry records could not be checked right now." };
  if (data?.registry_ref) return { tied: data.registry_ref as string, hits: [], problem: null };
  const [found, answers] = await Promise.all([registrySearch(horse.name), loadRows<Answer>(sb.from("horse_record_answers").select("record_id,is_same").eq("animal_id", animalId))]);
  const no = new Set(answers.rows.filter((a) => !a.is_same).map((a) => a.record_id));
  const hits = found.rows.filter((r) => !no.has(r.horse_id)).flatMap((r): RecordHit[] => {
    const m = recordMatch(horse, r);
    return m && m.percent >= least ? [{ id: r.horse_id, name: r.name, ...m, line: horseLine(r.breed, r.color, r.sex, r.foaled && `foaled ${r.foaled}`) }] : [];
  });
  return { tied: null, hits: hits.sort((a, b) => b.percent - a.percent), problem: found.problem ?? (answers.state === "error" ? "Your earlier answers didn't load." : null) };
}
