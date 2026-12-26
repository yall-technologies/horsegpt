"use server";
import { horseLine } from "@/components/horses/horse-card";
import { registrySearch } from "@/lib/data/breeding";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";
import { cleanName, type ParentHit } from "../domain/parent-choice";

/** Horses with this name: the ones in HorseGPT this member may see, then registry records. */
export async function findParent(typed: string): Promise<{ hits: ParentHit[]; problem: string | null }> {
  const name = cleanName(String(typed ?? ""));
  if (!name) return { hits: [], problem: "Type a name first." };
  if (!(await getMe())) return { hits: [], problem: "Sign in again." };
  const like = `%${name.replace(/[%_\\]/g, "\\$&")}%`;
  const [{ data, error }, records] = await Promise.all([
    (await supabaseServer()).from("animals").select("id,name,breed,foal_year").ilike("name", like).is("hidden_at", null).order("name").limit(LIST.parentHits), registrySearch(name)]);
  const here = ((data ?? []) as { id: string; name: string; breed: string | null; foal_year: number | null }[]).map((h) => ({ ref: `a:${h.id}`, name: h.name, line: [horseLine(h.breed, h.foal_year), "in HorseGPT"].filter(Boolean).join(" · ") }));
  return { hits: [...here, ...records.rows.map((r) => ({ ref: `r:${r.horse_id}`, name: r.name, line: [horseLine(r.breed, r.foaled), "registry record"].filter(Boolean).join(" · ") }))],
    problem: error ? "Horses in HorseGPT didn't load, so only registry records show." : records.problem };
}
