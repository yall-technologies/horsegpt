import "server-only";
import { addFoalAnimal, myHorses, type Breeding } from "@/lib/data/breeding";
import { supabaseServer } from "@core/supabase/server";

type Foal = { existing: string | null; name: string; sex: "filly" | "colt" | "unknown"; color: string | null; year: number };
type Kept = { ok: true; id: string } | { ok: false; error: string };

/** The foal's own page: one already in My horses, or a new one. Either way its sire and dam are tied to it. */
export async function keepFoal(b: Breeding, f: Foal): Promise<Kept> {
  let id = f.existing;
  if (id) {
    if (!(await myHorses()).rows.some((h) => h.id === id)) return { ok: false, error: "Pick one of your own horses." };
    if (id === b.mare_animal_id || id === b.stallion_animal_id) return { ok: false, error: "That's the foal's parent. Pick the foal." };
  } else {
    const added = await addFoalAnimal({ name: f.name, sex: f.sex, color: f.color, foalYear: f.year, sire: b.stallion_name, dam: b.mare_name, breed: null });
    if (!added.ok) return added;
    id = added.id;
  }
  const sb = await supabaseServer();
  const parents = [
    { side: "sire", animal: b.stallion_animal_id, registry: b.stallion_registry_id, name: b.stallion_name },
    { side: "dam", animal: b.mare_animal_id, registry: b.mare_registry_id, name: b.mare_name },
  ];
  for (const p of parents) {
    if (!p.name) continue;
    // A parent someone already set on the foal stays; nothing is written over.
    const tie = { animal_id: id, side: p.side, parent_name: p.name, source: "user" };
    const { data: had } = await sb.from("animal_parentage").select("side").eq("animal_id", id).eq("side", p.side).limit(1);
    if (had?.length) continue;
    const full = await sb.from("animal_parentage").insert({ ...tie, parent_animal_id: p.animal, parent_registry_id: p.registry });
    // A private stallion's page can't be tied by someone who can't open it, so his name is kept.
    if (full.error) await sb.from("animal_parentage").insert(tie);
  }
  return { ok: true, id };
}
