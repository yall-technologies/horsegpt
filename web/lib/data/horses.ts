import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { getFoals, getPedigree, searchHorses, RegistryUnavailable, type Ancestor, type Foal, type HorseHit } from "@/lib/registry";
import { animalForRef } from "@/lib/data/animal-for-ref";
import { loadNumbers } from "@/lib/data/horse-numbers";
import { coverPaths, photoLinks } from "@/lib/data/horse-photos";
import { loadRows, type Loaded } from "@core/data/safe";
import { stampCached } from "@core/data/stamp";
import { fileKindLabel } from "@core/records/horse-file-kinds";

// Everything the horse screens read. Registry horses have the registry id ("39616");
// horses a member added themselves have "a-<uuid>" (horsegpt.animals).

export type HorseRecord = {
  ref: string;                 // id used in the address
  source: "registry" | "member";
  name: string;                // registered name
  callName: string | null;     // barn / call name
  breed: string | null; sex: string | null; color: string | null; foaled: string | null; regNo: string | null;
  sire: string | null; dam: string | null;
  markings?: string | null; foalYear?: number | null; foaledOn?: string | null; jobs?: string[]; photoPath?: string | null;
};

export type PedigreeResult = { byPath: Map<string, Ancestor>; problem: string | null };

export type HealthItem = { id: string; kind: string; title: string; done_on: string | null; due_on: string | null; note?: string | null };
export type ResultItem = { id: string; event_name: string; event_date: string | null; class_name: string | null; placing: string | null; time_text: string | null };
export type FileItem = { id: string; title: string; kind: string | null; added_at: string; url?: string | null; is_pdf?: boolean; mine?: boolean };
export type MyHorse = { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; registry_ref: string | null; sale_status?: string | null; photo_path?: string | null; lives_at_text?: string | null; lives_at_profile_id?: string | null };

const isMemberRef = (ref: string) => /^a-[0-9a-f-]{36}$/.test(ref);

export async function getHorse(ref: string, nameHint?: string): Promise<{ horse: HorseRecord | null; problem: string | null }> {
  const sb = await supabaseServer();
  if (isMemberRef(ref)) {
    const [{ data }, numbers] = await Promise.all([
      sb.from("animals").select("id,name,barn_name,breed,sex,color,foal_year,foaled_on,jobs,sire,dam,registry_ref,markings,photo_path").eq("id", ref.slice(2)).maybeSingle(),
      loadNumbers(ref.slice(2)),
    ]);
    if (!data) return { horse: null, problem: null };
    return { horse: { ref, source: "member", name: data.name, callName: data.barn_name, breed: data.breed, sex: data.sex, color: data.color,
      foaled: data.foaled_on ?? (data.foal_year ? String(data.foal_year) : null), regNo: numbers.rows.find((n) => n.kind === "registration")?.value ?? null, sire: data.sire, dam: data.dam,
      markings: data.markings, foalYear: data.foal_year, foaledOn: data.foaled_on, jobs: data.jobs ?? [], photoPath: data.photo_path }, problem: null };
  }
  // Registry horse: the registry has no "get by id", so find it by name and match the id.
  let hit: HorseHit | undefined;
  let problem: string | null = null;
  if (nameHint) {
    try { hit = (await searchHorses(nameHint)).find((h) => h.horse_id === ref); }
    catch (e) { problem = e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now."; }
  }
  // A member's own copy of this registry horse can add the call name.
  const { data: mine } = await sb.from("animals").select("barn_name").eq("registry_ref", ref).not("barn_name", "is", null).limit(1);
  const callName = (mine?.[0]?.barn_name as string | undefined) ?? null;
  return { horse: { ref, source: "registry", name: hit?.name ?? nameHint ?? "Unnamed horse", callName, breed: hit?.breed ?? null, sex: hit?.sex ?? null,
    color: hit?.color ?? null, foaled: hit?.foaled ?? null, regNo: hit?.reg_no ?? null, sire: null, dam: null }, problem };
}

export async function getHorsePedigree(horse: HorseRecord): Promise<PedigreeResult> {
  const byPath = new Map<string, Ancestor>();
  if (horse.source === "member") {
    const blank = { gen: "1", ancestor_breed: null, ancestor_color: null, ancestor_foaled: null, ancestor_sex: null };
    if (horse.sire) byPath.set("S", { ...blank, path: "S", ancestor_name: horse.sire });
    if (horse.dam) byPath.set("D", { ...blank, path: "D", ancestor_name: horse.dam });
    // Ancestors up to 5 generations ('sire', 'dam.sire' ...), each with the source the member (or their upload) gave.
    const sb = await supabaseServer();
    const r = await loadRows<{ side: string; parent_name: string | null }>(sb.from("animal_parentage").select("side,parent_name").eq("animal_id", horse.ref.slice(2)).limit(100));
    for (const row of r.rows) {
      if (!row.parent_name) continue;
      const path = row.side.split(".").map((x) => (x === "sire" ? "S" : "D")).join("");
      byPath.set(path, { ...blank, gen: String(path.length), path, ancestor_name: row.parent_name });
    }
    return { byPath, problem: r.state === "error" ? "Some ancestors could not be read right now." : null };
  }
  try {
    for (const a of await getPedigree(horse.ref)) byPath.set(a.path, a);
    return { byPath, problem: null };
  } catch (e) {
    return { byPath, problem: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now." };
  }
}

export async function getOffspring(name: string): Promise<{ rows: Foal[]; problem: string | null }> {
  try { return { rows: await getFoals(name), problem: null }; }
  catch (e) { return { rows: [], problem: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now." }; }
}

// Backend (20261216120000_horsegpt_horses_results.sql, 20261216110000_horsegpt_uploads.sql). A registry horse
// has records only once a member's horse is tied to it (animals.registry_ref); a member horse is "a-<uuid>".
// Row security decides who sees what: a member's own records are never behind a paid plan.
async function animalIdFor(ref: string): Promise<string | null | "error"> {
  const found = await animalForRef(ref);
  return found.state === "error" ? "error" : found.id;
}
const none = <T,>(id: string | null | "error"): Loaded<T> => ({ rows: [], state: id === "error" ? "error" : "ok" });

// care_records (area_code, kind, occurred_on, title, next_due_on), newest first.
export async function getHorseHealth(ref: string): Promise<Loaded<HealthItem>> {
  const id = await animalIdFor(ref);
  if (!id || id === "error") return none(id);
  const sb = await supabaseServer();
  const res = await loadRows<{ id: string; kind: string; title: string | null; occurred_on: string | null; next_due_on: string | null; details: { findings?: string; givenBy?: string } | null }>(
    sb.from("care_records").select("id,kind,title,occurred_on,next_due_on,details").eq("animal_id", id).order("occurred_on", { ascending: false }).limit(200));
  return { ...res, rows: res.rows.map((r) => ({ id: r.id, kind: r.kind.replace(/_/g, " "), title: r.title ?? r.kind.replace(/_/g, " "), done_on: r.occurred_on, due_on: r.next_due_on,
    note: [r.details?.findings, r.details?.givenBy ? `By ${r.details.givenBy}` : null].filter(Boolean).join(" · ") || null })) };
}

// results joined to their event and class (events.name, events.starts_on, classes.name).
export async function getHorseResults(ref: string): Promise<Loaded<ResultItem>> {
  const id = await animalIdFor(ref);
  if (!id || id === "error") return none(id);
  const sb = await supabaseServer();
  type Row = { id: string; place: number | null; time_text: string | null; no_time_code: string | null; events: { name: string; starts_on: string | null } | null; classes: { name: string } | null };
  const res = await loadRows<Row>(sb.from("results").select("id,place,time_text,no_time_code,events(name,starts_on),classes(name)").eq("animal_id", id).order("created_at", { ascending: false }).limit(500));
  return { ...res, rows: res.rows.map((r) => ({ id: r.id, event_name: r.events?.name ?? "Event", event_date: r.events?.starts_on ?? null, class_name: r.classes?.name ?? null,
    placing: r.place ? `Place ${r.place}` : null, time_text: r.time_text ?? r.no_time_code })) };
}

// uploads about this horse (the member's own and ones shared with them).
export async function getHorseFiles(ref: string): Promise<Loaded<FileItem>> {
  const id = await animalIdFor(ref);
  if (!id || id === "error") return none(id);
  const sb = await supabaseServer();
  const me = (await sb.auth.getUser()).data.user?.id ?? null;
  const res = await loadRows<{ id: string; owner_id: string; title: string | null; file_name: string | null; file_path: string | null; mime_type: string | null; kind_detected: string | null; kind_hint: string | null; created_at: string }>(
    sb.from("uploads").select("id,owner_id,title,file_name,file_path,mime_type,kind_detected,kind_hint,created_at").eq("animal_id", id).neq("status", "undone").order("created_at", { ascending: false }).limit(200));
  // Signed links (10 minutes) so the file opens; the records bucket only signs files this member may see.
  const paths = res.rows.map((r) => r.file_path).filter((x): x is string => Boolean(x));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await sb.storage.from("records").createSignedUrls(paths, 600);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  return { ...res, rows: res.rows.map((r) => ({ id: r.id, title: r.title ?? r.file_name ?? "File", kind: fileKindLabel(r.kind_hint ?? r.kind_detected),
    added_at: r.created_at.slice(0, 10), url: r.file_path ? urls.get(r.file_path) ?? null : null, is_pdf: /pdf/.test(r.mime_type ?? ""), mine: Boolean(me) && r.owner_id === me })) };
}

// The member's own animals row for this page (their copy of a registry horse, or the member horse itself),
// whether they may edit it (owner or Can edit), and a signed link to its photo.
export type HorseAccess = { animalId: string | null; canEdit: boolean; photoPath: string | null; photoUrl: string | null };
export async function getHorseAccess(ref: string): Promise<HorseAccess> {
  const { id: animalId } = await animalForRef(ref);
  if (!animalId) return { animalId, canEdit: false, photoPath: null, photoUrl: null };
  const sb = await supabaseServer();
  const [edit, row, covers] = await Promise.all([
    sb.rpc("can_edit_animal", { p_animal: animalId }), sb.from("animals").select("photo_path").eq("id", animalId).maybeSingle(), coverPaths([animalId]),
  ]);
  const photoPath = (row.data?.photo_path as string | null | undefined) ?? null;
  const main = covers.get(animalId) ?? photoPath;
  return { animalId, canEdit: edit.data === true, photoPath, photoUrl: main ? (await photoLinks([main])).get(main) ?? null : null };
}

// horsegpt.my_horses(): horses the member owns or is tied to (co-owner, rider, trainer...).
export async function getMyHorses(): Promise<Loaded<MyHorse>> {
  return stampCached("my_horses", null, async () => {
    const sb = await supabaseServer();
    return loadRows<MyHorse>(sb.rpc("my_horses"));
  }, (v) => v.state !== "ok");
}

/** Same shape as sb.rpc("my_horses") ({ data, error }) but from getMyHorses()' kept copy (per member, until data_stamp
 * changes). Load test Dec 16 round 3: my_horses was 11% of database time from callers that skipped the cache. */
export async function myHorsesRpc(): Promise<{ data: unknown[] | null; error: { message: string; code?: string } | null }> {
  const r = await getMyHorses();
  if (r.state === "ok") return { data: r.rows, error: null };
  return { data: null, error: { message: "my_horses failed", code: r.state === "missing" ? "PGRST202" : undefined } };
}

export function horseHref(h: { id: string; name: string; registry_ref?: string | null }) {
  return h.registry_ref ? `/horses/${encodeURIComponent(h.registry_ref)}?name=${encodeURIComponent(h.name)}` : `/horses/a-${h.id}`;
}
