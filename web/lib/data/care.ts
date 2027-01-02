import "server-only";
import { cache } from "react";
import { isAreaSlug, type AreaSlug } from "@/lib/areas";
import type { CareField } from "@/lib/care-fields";
import { getTz } from "@core/config/tz";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { stampCached } from "@core/data/stamp";

// Horses, care records and helper answers. Backend: 20261216130000_horsegpt_barn_care.sql (schema horsegpt).
//   my_care_horses(p_barn) -> horses the member owns or cares for (shares, barn team); details from animals.
//   care_records (animal_id NOT NULL, area_code, kind, occurred_on, title, details jsonb, ...), written through
//     care_record_add(p_animal, p_area, p_kind, p_occurred_on, p_details, p_title, ..., p_tz) -> {record_id, event_id}.
//     kind must be a row of care_record_kinds for that area; the app's finer kind (trim, reset, float...) is kept in
//     details.app_kind and read back from there.
//   expenses (amount_cents, kind, spent_on, care_record_id) hold a record's cost (also copied into details.cost).
//   care_helper_asks (user_id, area_code, animal_id, question_key ^[a-z0-9_.]{2,60}$, question_text, status, answer jsonb).

export type Horse = {
  id: string; name: string; barnName: string | null; breed: string | null; sex: string | null;
  color: string | null; foalYear: number | null; registryRef: string | null;
  /** Marked sold: its records stay, but it is off the lists of horses to look after. */ past?: boolean;
};
/** The name people use around the barn, then the registered name. */
export const callName = (h: Pick<Horse, "name" | "barnName">) => h.barnName?.trim() || h.name;

export type CareDetails = Partial<Record<Exclude<CareField, "spots">, string>> & {
  spots?: string[]; approx?: boolean; fileName?: string; filePath?: string;
  visit?: "exam" | "treatment" | "lameness"; // a vet's visit (see lib/data/vet.ts)
};
export type CareRecord = {
  id: string; animalId: string | null; area: AreaSlug; kind: string; title: string; date: string;
  details: CareDetails; cost: number | null; createdAt: string;
  /** Set on records read from the database: which copy this is, who wrote it, its dates and photos, and whether only the owner sees it. */
  version?: number; createdBy?: string; nextDueOn?: string | null; expiresOn?: string | null; filePaths?: string[]; onlyMe?: boolean;
};

type HorseRow = { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; registry_ref: string | null; sale_status?: string | null };
const toHorse = (r: HorseRow): Horse => ({
  id: r.id, name: r.name, barnName: r.barn_name, breed: r.breed, sex: r.sex, color: r.color, foalYear: r.foal_year, registryRef: r.registry_ref, past: r.sale_status === "sold",
});

/** The horses the member owns or looks after, by call name. */
export const listHorses = cache(async (): Promise<Loaded<Horse>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const care = await sb.rpc("my_care_horses", { p_barn: null });
  const ids = loaded((care.data ?? []) as { animal_id: string }[], care.error, "listHorses my_care_horses");
  if (!ids.rows.length) return { rows: [], failed: ids.failed };
  const { data, error } = await sb.from("animals")
    .select("id,name,barn_name,breed,sex,color,foal_year,registry_ref,sale_status")
    .in("id", ids.rows.map((r) => r.animal_id).slice(0, 1000)).is("hidden_at", null).limit(1000);
  const out = loaded((data ?? []) as HorseRow[], error, "listHorses");
  const rows = out.rows.map(toHorse).sort((a, b) => callName(a).localeCompare(callName(b)));
  return { rows, failed: out.failed };
});

/** The horses still being looked after: the ones marked sold are left out, except the one a page was opened for. */
export async function listCurrentHorses(keep?: string | null): Promise<Loaded<Horse>> {
  const all = await listHorses();
  return { ...all, rows: all.rows.filter((h) => !h.past || h.id === keep) };
}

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

// ---------------------------------------------------------------- app kinds <-> care_record_kinds
// App kinds that are not a backend kind of their own. Everything else is saved under its own name.
const TO_DB: Record<string, string> = {
  medication: "medication_dose", vitals: "measurement", trim: "farrier", reset: "farrier", new_shoes: "farrier",
  float: "dental", dental_exam: "dental", feed_plan: "feed_note", supplement: "supplement_change",
};
// A general note has its own kind in every area ("note_<area>", migration 20261216230000_horsegpt_screen_gaps.sql), on a horse or barn-wide
// (care_records.barn_id, no horse), written through care_note_add(p_area, p_body, p_animal, p_barn, p_occurred_on, p_title).
const dbKind = (appKind: string): string => TO_DB[appKind] ?? appKind;
const FROM_DB: Record<string, string> = { medication_dose: "medication", measurement: "vitals", supplement_change: "supplement", feed_note: "feed_plan" };

// Expense kinds (expenses.kind check list) by area.
const EXPENSE_KIND: Partial<Record<AreaSlug, string>> = {
  health: "vet", vaccines: "vet", travel: "vet", farrier: "farrier", dental: "dental", feed: "feed", barn: "board",
  training: "training", lessons: "training", entries: "entries", breeding: "breeding", staff: "staff",
};

type RecordRow = {
  id: string; animal_id: string | null; area_code: string; kind: string; title: string | null; occurred_on: string;
  details: (CareDetails & { app_kind?: string; cost?: number }) | null; created_at: string; expenses?: { amount_cents: number }[] | null;
  version: number; created_by: string; next_due_on: string | null; expires_on: string | null; file_paths: string[] | null; only_me: boolean;
};
const toRecord = (r: RecordRow): CareRecord => {
  const { app_kind, cost, ...rest } = r.details ?? {};
  const spread = rest as Record<string, unknown>;
  // Records brought in from a file keep their words under "notes".
  if (!rest.findings && typeof spread.notes === "string") rest.findings = spread.notes;
  const isNote = r.kind.startsWith("note_");
  const details: CareDetails = isNote && "body" in rest ? { findings: String((rest as { body?: unknown }).body ?? "") } : rest;
  const spent = (r.expenses ?? []).reduce((s, e) => s + Number(e.amount_cents), 0);
  return {
    id: r.id, animalId: r.animal_id, area: isAreaSlug(r.area_code) ? r.area_code : "health",
    kind: isNote ? "note" : app_kind ?? FROM_DB[r.kind] ?? r.kind, title: r.title ?? "", date: r.occurred_on, details,
    cost: (r.expenses ?? []).length ? spent / 100 : typeof cost === "number" ? cost : null, createdAt: r.created_at,
    version: r.version, createdBy: r.created_by, nextDueOn: r.next_due_on, expiresOn: r.expires_on, filePaths: r.file_paths ?? [], onlyMe: r.only_me,
  };
};

/** Care records, newest first. Filter by horse, areas and kinds. */
export async function listCareRecords(opts: { horseId?: string; areas?: AreaSlug[]; kinds?: string[]; limit?: number } = {}): Promise<Loaded<CareRecord>> {
  return stampCached("care", opts, () => listCareRecordsFresh(opts), (v) => v.failed);
}

async function listCareRecordsFresh(opts: { horseId?: string; areas?: AreaSlug[]; kinds?: string[]; limit?: number }): Promise<Loaded<CareRecord>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  let q = sb.from("care_records").select("id,animal_id,area_code,kind,title,occurred_on,details,created_at,version,created_by,next_due_on,expires_on,file_paths,only_me,expenses(amount_cents)");
  if (opts.horseId) q = q.eq("animal_id", opts.horseId);
  if (opts.areas?.length) q = q.in("area_code", opts.areas);
  if (opts.kinds?.length) q = q.in("kind", [...new Set(opts.kinds.flatMap((k) => [k, TO_DB[k] ?? k, ...(k === "note" && opts.areas ? opts.areas.map((a) => `note_${a}`) : [])]))]);
  const { data, error } = await q.order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(Math.min(opts.limit ?? 200, 2000));
  const out = loaded((data ?? []) as RecordRow[], error, "listCareRecords");
  let rows = out.rows.map(toRecord);
  if (opts.kinds?.length) rows = rows.filter((r) => opts.kinds!.includes(r.kind));
  return { rows, failed: out.failed };
}

export type NewCareRecord = {
  animalId: string | null; area: AreaSlug; kind: string; title: string; date: string; details?: CareDetails; cost?: number | null;
  providerId?: string | null; nextDueOn?: string | null; onlyMe?: boolean; // a pro's record: who gave it, and when the recheck is due
};

export async function addCareRecord(r: NewCareRecord): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (r.kind === "note") {
    // A note goes on the horse, or on the whole barn (the member's first farm page) when no horse is picked.
    const body = (r.details?.findings ?? r.title ?? "").trim();
    if (!body) return { ok: false, error: "Write the note first." };
    const barn = r.animalId ? null : await getMyBarn();
    if (!r.animalId && !barn) return { ok: false, error: "Add your barn page first, or pick a horse for this note." };
    const { data: noteId, error: noteErr } = await sb.rpc("care_note_add", {
      p_area: r.area, p_body: body.slice(0, 4000), p_animal: r.animalId, p_barn: barn?.id ?? null, p_occurred_on: r.date, p_title: r.title || null,
    });
    if (noteErr || !noteId) return savedError(noteErr, "addCareRecord");
    return { ok: true, id: String(noteId) };
  }
  if (!r.animalId) return { ok: false, error: "Pick a horse for this record. Only notes can go on the whole barn." };
  const kind = dbKind(r.kind);
  const details: Record<string, unknown> = { ...(r.details ?? {}) };
  if (kind !== r.kind) details.app_kind = r.kind;
  if (r.cost != null) details.cost = r.cost;
  if (r.onlyMe) details.only_me = true; // the database moves this off the details and hides the record from its first moment
  const { data, error } = await sb.rpc("care_record_add", {
    p_animal: r.animalId, p_area: r.area, p_kind: kind, p_occurred_on: r.date, p_details: details, p_title: r.title || null, p_tz: await getTz(),
    ...(r.providerId ? { p_provider: r.providerId } : {}), ...(r.nextDueOn ? { p_next_due_on: r.nextDueOn } : {}),
  });
  const id = (data as { record_id?: string } | null)?.record_id;
  if (error || !id) return savedError(error, "addCareRecord");
  if (r.cost != null && r.cost > 0) {
    const { error: e2 } = await sb.from("expenses").insert({
      animal_id: r.animalId, kind: EXPENSE_KIND[r.area] ?? "other", amount_cents: Math.round(r.cost * 100), spent_on: r.date,
      care_record_id: id, notes: r.title.slice(0, 1000) || null,
    });
    if (e2) console.error("[care data] addCareRecord expense:", e2.message); // the cost stays on the record (details.cost)
  }
  return { ok: true, id };
}

/** Update one of the horse's fields from a helper answer (for example sex). Only fields the helper asks about. */
export async function updateHorseField(horseId: string, field: "sex", value: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("animals").update({ [field]: value }).eq("id", horseId).eq("owner_id", userId);
  if (error) return savedError(error, "updateHorseField");
  return { ok: true, id: horseId };
}

// ---------------------------------------------------------------- helper answers (care_helper_asks)
export type HelperAnswer = { questionKey: string; animalId: string | null; status: "answered" | "skipped"; askedAt: string };

// question_key allows only a-z 0-9 _ . : "due:<uuid>:<date>" is stored as "due.<uuid with _>.<date with _>".
// The exact app key is also kept in answer.key.
const encodeKey = (k: string) => k.toLowerCase().replace(/:/g, ".").replace(/[^a-z0-9_.]/g, "_").slice(0, 60);
const decodeKey = (k: string) => (k.startsWith("due.") ? k.replace(/^due\./, "due:").replace(/\.(?=\d{4}_)/, ":").replace(/_/g, "-") : k);

/** Questions the member already answered or skipped, so helpers never ask them again. */
export const listHelperAnswers = cache(async (): Promise<Loaded<HelperAnswer>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("care_helper_asks").select("question_key,animal_id,status,asked_at,created_at,answer")
    .eq("user_id", userId).in("status", ["answered", "skipped"]).order("created_at", { ascending: false }).limit(2000);
  type Row = { question_key: string; animal_id: string | null; status: "answered" | "skipped"; asked_at: string | null; created_at: string; answer: { key?: string } | null };
  const out = loaded((data ?? []) as Row[], error, "listHelperAnswers");
  return {
    rows: out.rows.map((r) => ({ questionKey: r.answer?.key ?? decodeKey(r.question_key), animalId: r.animal_id, status: r.status, askedAt: r.asked_at ?? r.created_at })),
    failed: out.failed,
  };
});

export async function saveHelperAnswer(a: {
  area: AreaSlug; animalId: string | null; questionKey: string; text: string; status: "answered" | "skipped"; answer: string | null; savedRecord: string | null;
}): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const now = new Date().toISOString();
  const text = a.text.trim().length >= 2 ? a.text.trim().slice(0, 300) : "Helper question";
  const { data, error } = await sb.from("care_helper_asks").insert({
    area_code: a.area, animal_id: a.animalId, question_key: encodeKey(a.questionKey), question_text: text, status: a.status,
    answer: { key: a.questionKey, value: a.answer, saved: a.savedRecord }, asked_at: now, answered_at: a.status === "answered" ? now : null,
  }).select("id").single();
  // A second skip of the same open question is already on file (one open row per question and horse).
  if (error?.code === "23505") return { ok: true, id: a.questionKey };
  if (error || !data) return savedError(error, "saveHelperAnswer");
  return { ok: true, id: (data as { id: string }).id };
}
