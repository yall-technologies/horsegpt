import "server-only";
import { db } from "@core/data/db";
import { feedLine, medLine } from "../domain/stall-card";

const READ = { vets: 20, links: 50, plans: 10, medications: 20 };

// What goes on a stall card beside the horse itself: vets, feeding and medication.
export type Vet = { id: string; name: string; business: string | null; phone: string | null; afterHours: string | null; forHorse: boolean };
export type StallExtras = { vets: Vet[]; feeding: string[]; medications: string[]; failed: boolean };

export async function stallExtras(horseId: string, today: string): Promise<StallExtras> {
  const { sb, userId } = await db();
  if (!userId) return { vets: [], feeding: [], medications: [], failed: false };
  const [prov, links, plans, meds] = await Promise.all([
    sb.from("providers").select("id,name,business_name,phone,after_hours_phone").eq("kind", "vet").order("created_at").limit(READ.vets),
    sb.from("provider_horses").select("provider_id,is_primary").eq("animal_id", horseId).limit(READ.links),
    sb.from("feed_plans").select("id,feeding_time,notes,feed_items(product,amount,unit,soaked,starts_on,stops_on)").eq("animal_id", horseId).limit(READ.plans),
    sb.from("medication_plans").select("drug,dose,dose_unit,route,every_hours,ends_on,starts_at").eq("animal_id", horseId).order("starts_at").limit(READ.medications),
  ]);
  const failed = [prov, links, plans, meds].some((r) => r.error && !["42P01", "PGRST205", "PGRST200"].includes(r.error.code ?? ""));
  const linked = new Map(((links.data ?? []) as { provider_id: string; is_primary: boolean }[]).map((l) => [l.provider_id, l.is_primary]));
  const vets: Vet[] = ((prov.data ?? []) as { id: string; name: string; business_name: string | null; phone: string | null; after_hours_phone: string | null }[])
    .map((p) => ({ id: p.id, name: p.name, business: p.business_name, phone: p.phone, afterHours: p.after_hours_phone, forHorse: linked.has(p.id) }))
    .sort((a, b) => Number(linked.get(b.id) ?? -1) - Number(linked.get(a.id) ?? -1));
  const ORDER = ["morning", "noon", "evening", "night"];
  type Item = { product: string; amount: number | null; unit: string | null; soaked: boolean; starts_on: string | null; stops_on: string | null };
  const feeding = ((plans.data ?? []) as { feeding_time: string; notes: string | null; feed_items: Item[] | null }[])
    .sort((a, b) => ORDER.indexOf(a.feeding_time) - ORDER.indexOf(b.feeding_time))
    .flatMap((p) => {
      const items = (p.feed_items ?? []).filter((i) => (!i.starts_on || i.starts_on <= today) && (!i.stops_on || i.stops_on >= today));
      const lines = items.map((i) => feedLine({ feedingTime: p.feeding_time, product: i.product, amount: i.amount, unit: i.unit, soaked: i.soaked }));
      return p.notes ? [...lines, `${(p.feeding_time[0] ?? "").toUpperCase()}${p.feeding_time.slice(1)}: ${p.notes}`] : lines;
    });
  const medications = ((meds.data ?? []) as { drug: string; dose: number | null; dose_unit: string | null; route: string | null; every_hours: number; ends_on: string | null; starts_at: string }[])
    .filter((m) => !m.ends_on || m.ends_on >= today)
    .map((m) => medLine({ drug: m.drug, dose: m.dose, doseUnit: m.dose_unit, route: m.route, everyHours: m.every_hours, endsOn: m.ends_on }));
  return { vets, feeding, medications, failed };
}
