import "server-only";
import { db } from "@core/data/db";
import { feedLine, medLine } from "../domain/stall-card";

/** Rows read for each horse (vets: for the member). */
const READ = { vets: 20, links: 50, plans: 10, medications: 20 };
/** Horses asked for in one read, small enough that no answer is cut off at the database's row limit. */
const HORSES_PER_READ = 20;
const NO_TABLE = ["42P01", "PGRST205", "PGRST200"];
const ORDER = ["morning", "noon", "evening", "night"];

// What goes on a stall card beside the horse itself: vets, feeding and medication.
export type Vet = { id: string; name: string; business: string | null; phone: string | null; afterHours: string | null; forHorse: boolean };
export type StallExtras = { vets: Vet[]; feeding: string[]; medications: string[]; failed: boolean };

type Provider = { id: string; name: string; business_name: string | null; phone: string | null; after_hours_phone: string | null };
type Link = { animal_id: string; provider_id: string; is_primary: boolean };
type Item = { product: string; amount: number | null; unit: string | null; soaked: boolean; starts_on: string | null; stops_on: string | null };
type Plan = { animal_id: string; feeding_time: string; notes: string | null; feed_items: Item[] | null };
type Med = { animal_id: string; drug: string; dose: number | null; dose_unit: string | null; route: string | null; every_hours: number; ends_on: string | null };

/** This horse's primary vet first, then its other vets, then the member's other vets. */
function vetsFor(providers: Provider[], links: Link[]): Vet[] {
  const linked = new Map(links.map((l) => [l.provider_id, l.is_primary]));
  const rank = (id: string) => Number(linked.get(id) ?? -1);
  return providers.map((p) => ({ id: p.id, name: p.name, business: p.business_name, phone: p.phone, afterHours: p.after_hours_phone, forHorse: linked.has(p.id) }))
    .sort((a, b) => rank(b.id) - rank(a.id));
}
function feedingFor(plans: Plan[], today: string): string[] {
  return [...plans].sort((a, b) => ORDER.indexOf(a.feeding_time) - ORDER.indexOf(b.feeding_time)).flatMap((p) => {
    const items = (p.feed_items ?? []).filter((i) => (!i.starts_on || i.starts_on <= today) && (!i.stops_on || i.stops_on >= today));
    const lines = items.map((i) => feedLine({ feedingTime: p.feeding_time, product: i.product, amount: i.amount, unit: i.unit, soaked: i.soaked }));
    return p.notes ? [...lines, `${(p.feeding_time[0] ?? "").toUpperCase()}${p.feeding_time.slice(1)}: ${p.notes}`] : lines;
  });
}
const medicationsFor = (meds: Med[], today: string) => meds.filter((m) => !m.ends_on || m.ends_on >= today)
  .map((m) => medLine({ drug: m.drug, dose: m.dose, doseUnit: m.dose_unit, route: m.route, everyHours: m.every_hours, endsOn: m.ends_on }));

async function readGroup(horseIds: string[], today: string): Promise<Record<string, StallExtras>> {
  const { sb } = await db();
  const [prov, links, plans, meds] = await Promise.all([
    sb.from("providers").select("id,name,business_name,phone,after_hours_phone").eq("kind", "vet").order("created_at").limit(READ.vets),
    sb.from("provider_horses").select("animal_id,provider_id,is_primary").in("animal_id", horseIds).limit(READ.links * horseIds.length),
    sb.from("feed_plans").select("animal_id,feeding_time,notes,feed_items(product,amount,unit,soaked,starts_on,stops_on)").in("animal_id", horseIds).limit(READ.plans * horseIds.length),
    sb.from("medication_plans").select("animal_id,drug,dose,dose_unit,route,every_hours,ends_on").in("animal_id", horseIds).order("starts_at").limit(READ.medications * horseIds.length),
  ]);
  const failed = [prov, links, plans, meds].some((r) => r.error && !NO_TABLE.includes(r.error.code ?? ""));
  const of = <T extends { animal_id: string }>(rows: unknown, id: string) => ((rows ?? []) as T[]).filter((r) => r.animal_id === id);
  return Object.fromEntries(horseIds.map((id) => [id, {
    vets: vetsFor((prov.data ?? []) as Provider[], of<Link>(links.data, id)),
    feeding: feedingFor(of<Plan>(plans.data, id), today),
    medications: medicationsFor(of<Med>(meds.data, id), today),
    failed,
  }]));
}

const NOTHING: StallExtras = { vets: [], feeding: [], medications: [], failed: false };

export async function stallExtrasFor(horseIds: string[], today: string): Promise<Record<string, StallExtras>> {
  const { userId } = await db();
  if (!userId) return {};
  const groups: string[][] = [];
  for (let from = 0; from < horseIds.length; from += HORSES_PER_READ) groups.push(horseIds.slice(from, from + HORSES_PER_READ));
  return Object.assign({}, ...(await Promise.all(groups.map((g) => readGroup(g, today)))));
}

export async function stallExtras(horseId: string, today: string): Promise<StallExtras> {
  return (await stallExtrasFor([horseId], today))[horseId] ?? NOTHING;
}
