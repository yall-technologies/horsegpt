import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { addDays } from "@/lib/care-dates";
import { horsePage } from "@/lib/horse-ref";
import { CARD } from "../config/limits";
import { newsOrder, type News } from "../domain/news";

type Horse = { id: string; name: string; barn_name: string | null };
type Foal = { parent_animal_id: string; created_at: string; animals: { id: string; name: string } | null };
type Result = { id: string; animal_id: string; place: number | null; time_text: string | null; created_at: string; events: { name: string } | null };

/** What's new with the horses I follow. The database leaves out anything I'm not allowed to see. */
export async function loadNews(horses: Horse[], today: string, days: number): Promise<{ rows: News[]; failed: boolean }> {
  if (!horses.length) return { rows: [], failed: false };
  const sb = await supabaseServer();
  const ids = horses.map((h) => h.id);
  const since = addDays(today, -days);
  const [marks, alerts, results, foals] = await Promise.all([
    loadRows<{ id: string; animal_id: string; title: string; created_at: string }>(sb.from("horse_milestones").select("id,animal_id,title,created_at").in("animal_id", ids).gte("created_at", since).order("created_at", { ascending: false }).limit(CARD.newsRows)),
    loadRows<{ id: string; animal_id: string; kind: string; place: string; created_at: string }>(sb.from("horse_alerts").select("id,animal_id,kind,place,created_at").in("animal_id", ids).is("found_at", null).limit(CARD.newsRows)),
    loadRows<Result>(sb.from("results").select("id,animal_id,place,time_text,created_at,events(name)").in("animal_id", ids).gte("created_at", since).order("created_at", { ascending: false }).limit(CARD.newsRows)),
    loadRows<Foal>(sb.from("animal_parentage").select("parent_animal_id,created_at,animals!animal_parentage_animal_id_fkey(id,name)").in("parent_animal_id", ids).in("side", ["sire", "dam"]).gte("created_at", since).limit(CARD.newsRows)),
  ]);
  const name = new Map(horses.map((h) => [h.id, h.barn_name || h.name]));
  const line = (id: string, about: string, at: string, words: string, href = horsePage(about)): News => ({ id, at, horse: name.get(about) ?? "A horse", words, href });
  return { failed: [marks, alerts, results, foals].some((r) => r.state === "error"), rows: newsOrder([
    ...marks.rows.map((m) => line(m.id, m.animal_id, m.created_at, m.title)),
    ...alerts.rows.map((a) => ({ ...line(a.id, a.animal_id, a.created_at, `is ${a.kind}. Last seen: ${a.place}`), urgent: true })),
    ...results.rows.map((r) => line(r.id, r.animal_id, r.created_at, [r.events?.name ?? "New result", r.place ? `place ${r.place}` : null, r.time_text].filter(Boolean).join(", "))),
    ...foals.rows.flatMap((f) => (f.animals ? [line(`foal-${f.animals.id}`, f.parent_animal_id, f.created_at, `has a foal in HorseGPT: ${f.animals.name}`, horsePage(f.animals.id))] : [])),
  ]) };
}
