import "server-only";
import { cookies } from "next/headers";
import { cleanItems, type ArenaItem, type Design } from "@/lib/tools/arena";
import type { Run } from "@/lib/tools/runs";
import { addDays, zonedToUtc } from "@/lib/care-dates";
import { feedLine, medLine } from "@/lib/tools/stall-card";
import { UNITS_COOKIE, isUnits, type Units } from "@/lib/units-system";
import { getTz } from "@core/config/tz";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";

// Data for the Tools area: units setting, saved runs (training_logs kind 'run'), arena designs,
// emergency contacts (lockbox functions) and what goes on a stall card. Row security limits all of it
// to the signed-in member.

// ---- units -------------------------------------------------------------------------------------------
/** The member's units: the cookie first (instant), then the saved setting, then US. */
export async function getUnits(): Promise<Units> {
  const c = (await cookies()).get(UNITS_COOKIE)?.value;
  if (isUnits(c)) return c;
  return (await getSavedUnits()) ?? "us";
}
export async function getSavedUnits(): Promise<Units | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.rpc("settings_get");
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as { units?: string } | null;
  return isUnits(row?.units) ? row!.units as Units : null;
}
export async function saveUnits(units: Units): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.rpc("settings_set", { p: { units } });
  if (error) return savedError(error, "saveUnits");
  return { ok: true, id: units };
}

// ---- runs --------------------------------------------------------------------------------------------
export type SavedRun = Run & { eventName: string | null; notes: string | null; source: string };
type RunRow = { id: string; animal_id: string | null; on_date: string; run_time_ms: number | null; splits_ms: number[] | null; pattern: string | null; event_name: string | null; notes: string | null; source: string; created_at: string };

export async function listRuns(limit = 500): Promise<Loaded<SavedRun>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("training_logs")
    .select("id,animal_id,on_date,run_time_ms,splits_ms,pattern,event_name,notes,source,created_at")
    .eq("rider_id", userId).eq("kind", "run").not("run_time_ms", "is", null)
    .order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  const out = loaded((data ?? []) as RunRow[], error, "listRuns");
  return {
    failed: out.failed,
    rows: out.rows.map((r) => ({
      id: r.id, horseId: r.animal_id, date: r.on_date, ms: r.run_time_ms!, splits: r.splits_ms, pattern: r.pattern,
      eventName: r.event_name, notes: r.notes, source: r.source, createdAt: r.created_at,
    })),
  };
}

export async function addRun(r: { horseId: string | null; date: string; ms: number; splits: number[] | null; pattern: string | null; eventName: string | null; notes: string | null; source: "timer" | "manual" | "video" }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_logs").insert({
    rider_id: userId, animal_id: r.horseId, kind: "run", on_date: r.date, run_time_ms: r.ms, splits_ms: r.splits?.length ? r.splits : null,
    pattern: r.pattern, event_name: r.eventName, notes: r.notes, source: r.source, what: r.pattern ? `${r.pattern} run` : "Run",
  }).select("id").single();
  if (error || !data) return savedError(error, "addRun");
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteRun(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("training_logs").delete().eq("id", id).eq("rider_id", userId).eq("kind", "run");
  if (error) return savedError(error, "deleteRun");
  return { ok: true, id };
}

// ---- arena designs -----------------------------------------------------------------------------------
export type SavedDesign = Design & { id: string; notes: string | null; updatedAt: string };
type DesignRow = { id: string; title: string; kind: Design["kind"]; width_m: number; length_m: number; items: unknown; notes: string | null; updated_at: string };
const toDesign = (r: DesignRow): SavedDesign => ({
  id: r.id, title: r.title, kind: r.kind, widthM: Number(r.width_m), lengthM: Number(r.length_m), items: cleanItems(r.items), notes: r.notes, updatedAt: r.updated_at,
});

export async function listDesigns(): Promise<Loaded<SavedDesign>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("arena_designs").select("id,title,kind,width_m,length_m,items,notes,updated_at")
    .eq("user_id", userId).order("updated_at", { ascending: false }).limit(200);
  const out = loaded((data ?? []) as DesignRow[], error, "listDesigns");
  return { rows: out.rows.map(toDesign), failed: out.failed };
}
export async function getDesign(id: string): Promise<SavedDesign | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("arena_designs").select("id,title,kind,width_m,length_m,items,notes,updated_at").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toDesign(data as DesignRow);
}
export async function saveDesign(d: { id?: string | null; title: string; kind: Design["kind"]; widthM: number; lengthM: number; items: ArenaItem[]; notes?: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const row = { title: d.title, kind: d.kind, width_m: d.widthM, length_m: d.lengthM, items: d.items, notes: d.notes ?? null };
  const q = d.id
    ? sb.from("arena_designs").update(row).eq("id", d.id).eq("user_id", userId).select("id").single()
    : sb.from("arena_designs").insert({ ...row, user_id: userId }).select("id").single();
  const { data, error } = await q;
  if (error || !data) return savedError(error, "saveDesign");
  return { ok: true, id: (data as { id: string }).id };
}
export async function renameDesign(id: string, title: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("arena_designs").update({ title }).eq("id", id).eq("user_id", userId).select("id").maybeSingle();
  if (error || !data) return error ? savedError(error, "renameDesign") : { ok: false, error: "That design isn't on your list." };
  return { ok: true, id };
}
export async function deleteDesign(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("arena_designs").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteDesign");
  return { ok: true, id };
}

// ---- emergency contacts ------------------------------------------------------------------------------
export type Contact = { id: string; name: string; relation: string | null; phone: string; sort: number };
export async function listContacts(): Promise<Loaded<Contact>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("emergency_contacts_list");
  return loaded((data ?? []) as Contact[], error, "listContacts");
}
export async function saveContact(c: { id?: string | null; name: string; phone: string; relation: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc("emergency_contact_save", { p_name: c.name, p_phone: c.phone, p_relation: c.relation, p_id: c.id ?? null });
  if (error) {
    if (error.message?.includes("HG_LIMIT")) return { ok: false, error: "You have as many emergency contacts as you can keep. Remove one first." };
    if (error.message?.includes("HG_NOT_FOUND")) return { ok: false, error: "That contact isn't on your list any more." };
    return savedError(error, "saveContact");
  }
  return { ok: true, id: data as string };
}
export async function removeContact(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.rpc("emergency_contact_remove", { p_id: id });
  if (error) return savedError(error, "removeContact");
  return { ok: true, id };
}

// ---- stall card --------------------------------------------------------------------------------------
export type Vet = { id: string; name: string; business: string | null; phone: string | null; afterHours: string | null; forHorse: boolean };
export type StallExtras = { vets: Vet[]; feeding: string[]; medications: string[]; failed: boolean };

/** Current medicines asked for in one read, far more than one horse gets. */
const MEDS_PER_READ = 200;
export async function stallExtras(horseId: string, today: string): Promise<StallExtras> {
  const { sb, userId } = await db();
  if (!userId) return { vets: [], feeding: [], medications: [], failed: false };
  const tomorrow = zonedToUtc(addDays(today, 1), "00:00", await getTz());
  // Finished medicines, and ones that start after today, are left out in the read itself, so they can't push out what the horse gets now.
  const [prov, links, plans, meds] = await Promise.all([
    sb.from("providers").select("id,name,business_name,phone,after_hours_phone").eq("kind", "vet").order("created_at").limit(20),
    sb.from("provider_horses").select("provider_id,is_primary").eq("animal_id", horseId).limit(50),
    sb.from("feed_plans").select("id,feeding_time,notes,feed_items(product,amount,unit,soaked,starts_on,stops_on)").eq("animal_id", horseId).limit(10),
    sb.from("medication_plans").select("drug,dose,dose_unit,route,every_hours,ends_on").eq("animal_id", horseId)
      .or(`ends_on.is.null,ends_on.gte.${today}`).lt("starts_at", tomorrow).order("starts_at").limit(MEDS_PER_READ),
  ]);
  // A full read may have left a medicine out: say so instead of printing a short list.
  const cut = (meds.data ?? []).length >= MEDS_PER_READ;
  const failed = cut || [prov, links, plans, meds].some((r) => r.error && !["42P01", "PGRST205", "PGRST200"].includes(r.error.code ?? ""));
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
  const medications = ((meds.data ?? []) as { drug: string; dose: number | null; dose_unit: string | null; route: string | null; every_hours: number; ends_on: string | null }[])
    .map((m) => medLine({ drug: m.drug, dose: m.dose, doseUnit: m.dose_unit, route: m.route, everyHours: m.every_hours, endsOn: m.ends_on }));
  return { vets, feeding, medications, failed };
}

// ---- horse weights, to pre-fill the calculators ---------------------------------------------------------
export type HorseWeight = { lb: number; on: string };
/** The latest weight written on each horse's care records (kind "weight"), in pounds. Only a plain number or a number with lb or kg counts. */
export async function latestWeights(horseIds: string[]): Promise<Record<string, HorseWeight>> {
  const { sb, userId } = await db();
  const out: Record<string, HorseWeight> = {};
  if (!userId || !horseIds.length) return out;
  const { data } = await sb.from("care_records").select("animal_id,occurred_on,details").eq("kind", "weight").in("animal_id", horseIds.slice(0, 500))
    .order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(800);
  for (const r of (data ?? []) as { animal_id: string; occurred_on: string; details: { result?: string; amount?: string } | null }[]) {
    if (out[r.animal_id]) continue;
    const text = `${r.details?.result ?? ""} ${r.details?.amount ?? ""}`;
    const m = /(\d[\d,]*(?:\.\d+)?)\s*(kg|kgs|kilos?|lb|lbs|pounds?)?/i.exec(text);
    if (!m) continue;
    let lb = Number((m[1] ?? "").replace(/,/g, ""));
    if (/^k/i.test(m[2] ?? "")) lb *= 2.20462;
    if (lb >= 100 && lb <= 3500) out[r.animal_id] = { lb: Math.round(lb), on: r.occurred_on };
  }
  return out;
}
