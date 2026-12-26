import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { Milestone } from "../domain/milestone";

type Row = Omit<Milestone, "day"> & { happened_on: string };

export async function loadMilestones(animalId: string): Promise<Loaded<Milestone>> {
  const sb = await supabaseServer();
  const r = await loadRows<Row>(sb.from("horse_milestones").select("id,happened_on,kind,title,note,pinned").eq("animal_id", animalId).order("happened_on", { ascending: false }).limit(LIST.milestones));
  return { ...r, rows: r.rows.map(({ happened_on, ...m }) => ({ ...m, day: happened_on })) };
}
