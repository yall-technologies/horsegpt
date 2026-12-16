import "server-only";
import { cache } from "react";
import { isAreaSlug, type AreaSlug } from "@/lib/areas";
import { convertText } from "@/lib/units";
import { db, loaded, savedError, type Loaded, type Saved } from "./db";
import { getUnits } from "./riding";

// Horses, care records and helper answers. Expected tables (horsegpt schema):
//   animals (exists): id, owner_id, name, barn_name, breed, sex, color, foal_year, registry_ref, hidden_at
//   profiles (exists): id, owner_id, kind='farm', name  -> the member's barn name on Today
//   care_records: id, animal_id, area, kind, title, date, details jsonb, cost, created_by, created_at
//   helper_questions: id, user_id, area, animal_id, question_key, text, status, answer, saved_record, asked_at

export type Horse = {
  id: string; name: string; barnName: string | null; breed: string | null; sex: string | null;
  color: string | null; foalYear: number | null; registryRef: string | null;
};
/** The name people use around the barn, then the registered name. */
export const callName = (h: Pick<Horse, "name" | "barnName">) => h.barnName?.trim() || h.name;

export type CareDetails = {
  product?: string; lot?: string; dose?: string; givenBy?: string; findings?: string; amount?: string;
  result?: string; until?: string; approx?: boolean; fileName?: string; filePath?: string;
};
export type CareRecord = {
  id: string; animalId: string | null; area: AreaSlug; kind: string; title: string; date: string;
  details: CareDetails; cost: number | null; createdAt: string;
};

type HorseRow = { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; registry_ref: string | null };
const toHorse = (r: HorseRow): Horse => ({
  id: r.id, name: r.name, barnName: r.barn_name, breed: r.breed, sex: r.sex, color: r.color, foalYear: r.foal_year, registryRef: r.registry_ref,
});

/** The member's own horses, by call name. */
export const listHorses = cache(async (): Promise<Loaded<Horse>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("animals")
    .select("id,name,barn_name,breed,sex,color,foal_year,registry_ref")
    .eq("owner_id", userId).is("hidden_at", null).order("name").limit(1000);
  const out = loaded((data ?? []) as HorseRow[], error, "listHorses");
  const rows = out.rows.map(toHorse).sort((a, b) => callName(a).localeCompare(callName(b)));
  return { rows, failed: out.failed };
});

export async function getHorse(id: string): Promise<Horse | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows } = await listHorses();
  return rows.find((h) => h.id === id) ?? null;
}

/** The member's barn (their first farm page), for "Today at ...". */
export const getMyBarn = cache(async (): Promise<{ id: string; name: string } | null> => {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("profiles").select("id,name").eq("owner_id", userId).eq("kind", "farm").order("created_at").limit(1);
  if (error || !data?.length) return null;
  return data[0] as { id: string; name: string };
});

type RecordRow = { id: string; animal_id: string | null; area: string; kind: string; title: string | null; date: string; details: CareDetails | null; cost: number | null; created_at: string };
const toRecord = (r: RecordRow): CareRecord => ({
  id: r.id, animalId: r.animal_id, area: isAreaSlug(r.area) ? r.area : "health", kind: r.kind, title: r.title ?? "",
  date: r.date, details: r.details ?? {}, cost: r.cost, createdAt: r.created_at,
});

/** Care records, newest first. Filter by horse, areas and kinds. */
export async function listCareRecords(opts: { horseId?: string; areas?: AreaSlug[]; kinds?: string[]; limit?: number } = {}): Promise<Loaded<CareRecord>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  let q = sb.from("care_records").select("id,animal_id,area,kind,title,date,details,cost,created_at");
  if (opts.horseId) q = q.eq("animal_id", opts.horseId);
  if (opts.areas?.length) q = q.in("area", opts.areas);
  if (opts.kinds?.length) q = q.in("kind", opts.kinds);
  const { data, error } = await q.order("date", { ascending: false }).order("created_at", { ascending: false }).limit(Math.min(opts.limit ?? 200, 2000));
  const out = loaded((data ?? []) as RecordRow[], error, "listCareRecords");
  // Weights, heights, distances and temperatures typed in the record show in the member's units.
  const u = await getUnits();
  const inUnits = (d: CareDetails): CareDetails => ({ ...d, ...Object.fromEntries((["amount", "result", "dose", "findings"] as const).filter((k) => d[k]).map((k) => [k, convertText(d[k]!, u)])) });
  return { rows: out.rows.map(toRecord).map((r) => ({ ...r, details: inUnits(r.details) })), failed: out.failed };
}

export type NewCareRecord = {
  animalId: string | null; area: AreaSlug; kind: string; title: string; date: string; details?: CareDetails; cost?: number | null;
};

export async function addCareRecord(r: NewCareRecord): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("care_records").insert({
    animal_id: r.animalId, area: r.area, kind: r.kind, title: r.title, date: r.date, details: r.details ?? {}, cost: r.cost ?? null, created_by: userId,
  }).select("id").single();
  if (error || !data) return savedError(error, "addCareRecord");
  return { ok: true, id: (data as { id: string }).id };
}

/** Update one of the horse's fields from a helper answer (for example sex). Only fields the helper asks about. */
export async function updateHorseField(horseId: string, field: "sex", value: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("animals").update({ [field]: value }).eq("id", horseId).eq("owner_id", userId);
  if (error) return savedError(error, "updateHorseField");
  return { ok: true, id: horseId };
}

export type HelperAnswer = { questionKey: string; animalId: string | null; status: "answered" | "skipped"; askedAt: string };

/** Questions the member already answered or skipped, so helpers never ask them again. */
export const listHelperAnswers = cache(async (): Promise<Loaded<HelperAnswer>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("helper_questions").select("question_key,animal_id,status,asked_at")
    .eq("user_id", userId).in("status", ["answered", "skipped"]).order("asked_at", { ascending: false }).limit(2000);
  const out = loaded((data ?? []) as { question_key: string; animal_id: string | null; status: "answered" | "skipped"; asked_at: string }[], error, "listHelperAnswers");
  return { rows: out.rows.map((r) => ({ questionKey: r.question_key, animalId: r.animal_id, status: r.status, askedAt: r.asked_at })), failed: out.failed };
});

export async function saveHelperAnswer(a: {
  area: AreaSlug; animalId: string | null; questionKey: string; text: string; status: "answered" | "skipped"; answer: string | null; savedRecord: string | null;
}): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("helper_questions").insert({
    user_id: userId, area: a.area, animal_id: a.animalId, question_key: a.questionKey, text: a.text, status: a.status,
    answer: a.answer, saved_record: a.savedRecord, asked_at: new Date().toISOString(),
  }).select("id").single();
  if (error || !data) return savedError(error, "saveHelperAnswer");
  return { ok: true, id: (data as { id: string }).id };
}
