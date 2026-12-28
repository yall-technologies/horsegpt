import "server-only";
import { db } from "@core/data/db";
import { feedLine, medLine } from "../domain/stall-card";

/** Rows asked for in one read. A read that has more than it gave back is reported (cut), never shown as if it were all. */
const ROWS_PER_READ = 1000;
/** Horses asked for in one read. */
const HORSES_PER_READ = 20;
const NO_TABLE = ["42P01", "PGRST205", "PGRST200"];
const ORDER = ["morning", "noon", "evening", "night"];

// What goes on a stall card beside the horse itself: vets, feeding and medication.
export type Vet = { id: string; name: string; business: string | null; phone: string | null; afterHours: string | null; forHorse: boolean };
export type StallExtras = { vets: Vet[]; feeding: string[]; medications: string[]; failed: boolean; cut: boolean };

type Provider = { id: string; name: string; business_name: string | null; phone: string | null; after_hours_phone: string | null };
type Link = { animal_id: string; provider_id: string; is_primary: boolean };
type Item = { plan_id: string; product: string; amount: number | null; unit: string | null; soaked: boolean; starts_on: string | null };
type Plan = { id: string; animal_id: string; feeding_time: string; notes: string | null };
type Med = { animal_id: string; drug: string; dose: number | null; dose_unit: string | null; route: string | null; every_hours: number; ends_on: string | null };
type Read = { data: unknown[] | null; count: number | null; error: { code?: string } | null };

/** This horse's primary vet first, then its other vets, then the member's other vets. */
function vetsFor(providers: Provider[], links: Link[]): Vet[] {
  const linked = new Map(links.map((l) => [l.provider_id, l.is_primary]));
  const rank = (id: string) => Number(linked.get(id) ?? -1);
  return providers.map((p) => ({ id: p.id, name: p.name, business: p.business_name, phone: p.phone, afterHours: p.after_hours_phone, forHorse: linked.has(p.id) }))
    .sort((a, b) => rank(b.id) - rank(a.id));
}
function feedingFor(plans: Plan[], all: Item[], today: string): string[] {
  return [...plans].sort((a, b) => ORDER.indexOf(a.feeding_time) - ORDER.indexOf(b.feeding_time)).flatMap((p) => {
    const items = all.filter((i) => i.plan_id === p.id && (!i.starts_on || i.starts_on <= today));
    const lines = items.map((i) => feedLine({ feedingTime: p.feeding_time, product: i.product, amount: i.amount, unit: i.unit, soaked: i.soaked }));
    return p.notes ? [...lines, `${(p.feeding_time[0] ?? "").toUpperCase()}${p.feeding_time.slice(1)}: ${p.notes}`] : lines;
  });
}
const medicationsFor = (meds: Med[]) => meds.map((m) => medLine({ drug: m.drug, dose: m.dose, doseUnit: m.dose_unit, route: m.route, everyHours: m.every_hours, endsOn: m.ends_on }));

async function readGroup(horseIds: string[], today: string): Promise<Record<string, StallExtras>> {
  const { sb } = await db();
  const all = { count: "exact" } as const;
  // Finished medicines and feed are left out in the read itself, so a long history can't push out what the horse gets now.
  const [prov, links, plans, meds] = await Promise.all([
    sb.from("providers").select("id,name,business_name,phone,after_hours_phone", all).eq("kind", "vet").order("created_at").limit(ROWS_PER_READ),
    sb.from("provider_horses").select("animal_id,provider_id,is_primary", all).in("animal_id", horseIds).limit(ROWS_PER_READ),
    sb.from("feed_plans").select("id,animal_id,feeding_time,notes", all).in("animal_id", horseIds).limit(ROWS_PER_READ),
    sb.from("medication_plans").select("animal_id,drug,dose,dose_unit,route,every_hours,ends_on", all).in("animal_id", horseIds)
      .or(`ends_on.is.null,ends_on.gte.${today}`).order("starts_at", { ascending: false }).limit(ROWS_PER_READ),
  ]);
  const planIds = ((plans.data ?? []) as Plan[]).map((p) => p.id);
  const items: Read = planIds.length
    ? await sb.from("feed_items").select("plan_id,product,amount,unit,soaked,starts_on", all).in("plan_id", planIds)
      .or(`stops_on.is.null,stops_on.gte.${today}`).order("created_at").limit(ROWS_PER_READ)
    : { data: [], count: 0, error: null };
  const reads: Read[] = [prov, links, plans, meds, items];
  const failed = reads.some((r) => r.error && !NO_TABLE.includes(r.error.code ?? ""));
  const cut = reads.some((r) => (r.count ?? 0) > (r.data?.length ?? 0));
  const of = <T extends { animal_id: string }>(rows: unknown, id: string) => ((rows ?? []) as T[]).filter((r) => r.animal_id === id);
  return Object.fromEntries(horseIds.map((id) => [id, {
    vets: vetsFor((prov.data ?? []) as Provider[], of<Link>(links.data, id)),
    feeding: feedingFor(of<Plan>(plans.data, id), (items.data ?? []) as Item[], today),
    medications: medicationsFor(of<Med>(meds.data, id)),
    failed, cut,
  }]));
}

const NOTHING: StallExtras = { vets: [], feeding: [], medications: [], failed: false, cut: false };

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
