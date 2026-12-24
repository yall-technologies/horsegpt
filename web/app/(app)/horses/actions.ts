"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { findDuplicate, normalizeBreed } from "@/lib/horse-names";
import { mergeEdit, type Fields } from "@/lib/merge-edit";

export type AddState = { error?: string };

const clip = (v: FormDataEntryValue | null, n: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, n) : null;
};
const SEXES = ["mare", "stallion", "gelding", "filly", "colt", "unknown"];

// "Add to my horses" on a registry horse: saves a copy in the member's own horses (existing animals table),
// linked to the registry record. The member's own records are free on every plan.
export async function addRegistryHorse(_: AddState, form: FormData): Promise<AddState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const ref = clip(form.get("ref"), 80);
  const name = clip(form.get("name"), 120);
  if (!ref || !name) return { error: "This horse is missing its registry record. Search for it again." };
  const year = Number(form.get("foaled"));
  const sex = String(form.get("sex") ?? "").toLowerCase();
  const sb = await supabaseServer();
  const { data: existing } = await sb.from("animals").select("id").eq("owner_id", me.userId).eq("registry_ref", ref).limit(1);
  if (!existing?.length) {
    const { error } = await sb.from("animals").insert({
      name, registry_ref: ref, breed: normalizeBreed(clip(form.get("breed"), 60)), color: clip(form.get("color"), 40),
      sex: SEXES.includes(sex) ? sex : null, foal_year: year >= 1950 && year <= 2100 ? year : null,
    });
    if (error) return { error: "The horse wasn't added. Check your signal and try again." };
  }
  revalidatePath("/horses");
  redirect(`/horses/${encodeURIComponent(ref)}?name=${encodeURIComponent(name)}&added=1`);
}

// ---------- Owner tools on a horse page: edit details, photo, files ----------
// All writes go through the member's own session, so the database rules decide who may change what:
// animals_update lets the owner and anyone the owners gave "Can edit"; uploads rows belong to whoever added them.

const UUID = /^[0-9a-f-]{36}$/i;
/** After an error: what they typed (so it isn't lost) and the values the next save compares with. */
export type EditState = { error?: string; saved?: boolean; typed?: Record<string, string>; was?: Fields; turn?: number };

async function editableAnimal(id: string) {
  if (!UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("can_edit_animal", { p_animal: id });
  return data === true ? sb : null;
}

const SALE = ["not_for_sale", "for_sale", "for_lease", "sold", "leased"];

const EDIT_COLS = "name,barn_name,breed,color,sex,foal_year,sire,dam,markings,sale_status,updated_at";
const FIELD_WORDS: Record<string, string> = { name: "registered name", barn_name: "barn name", breed: "breed", color: "color", sex: "sex", foal_year: "year foaled", sire: "sire", dam: "dam", markings: "markings", sale_status: "status" };

// What the form showed when it was opened. A broken value counts as "nothing", so every difference is asked about.
function openedWith(form: FormData): Fields {
  try { const v = JSON.parse(String(form.get("was") ?? "{}")); return v && typeof v === "object" ? v as Fields : {}; } catch { return {}; }
}

export async function updateHorse(last: EditState, form: FormData): Promise<EditState> {
  const typed = Object.fromEntries(Object.keys(FIELD_WORDS).map((k) => [k, String(form.get(k) ?? "")]));
  const was = openedWith(form);
  const stop = (error: string, now: Fields = was): EditState => ({ error, typed, was: now, turn: (last.turn ?? 0) + 1 });
  const me = await getMe();
  if (!me) return stop("Sign in again.");
  const id = String(form.get("animal") ?? "");
  const sb = await editableAnimal(id);
  if (!sb) return stop("Only this horse's owners and people with Can edit can change it.");
  const name = clip(form.get("name"), 120);
  if (!name) return stop("Type the horse's name.");
  const yearRaw = String(form.get("foal_year") ?? "").trim();
  const year = yearRaw ? Number(yearRaw) : null;
  if (year !== null && !(Number.isInteger(year) && year >= 1950 && year <= new Date().getFullYear() + 1)) return stop("Type the year foaled as 4 digits, like 2019.");
  const sex = String(form.get("sex") ?? "").toLowerCase();
  const barnName = clip(form.get("barn_name"), 60);
  // 2.98: the same horse twice on one account (typo or second copy) is caught before it saves.
  const [{ data: mine }, { data: row }] = await Promise.all([
    sb.from("animals").select("id,name,barn_name").eq("owner_id", me.userId).limit(500),
    sb.from("animals").select(EDIT_COLS).eq("id", id).maybeSingle()]);
  const dup = findDuplicate(mine ?? [], name, barnName, id);
  if (dup) return stop(`You already have a horse called ${dup.barn_name || dup.name}. Use a different name, or open that horse instead.`);
  if (!row) return stop("That didn't save. Check your signal and try again.");
  const { updated_at: seen, ...now } = row;
  const { patch, clashes } = mergeEdit(was, {
    name, barn_name: barnName, breed: normalizeBreed(clip(form.get("breed"), 60)), color: clip(form.get("color"), 40),
    sex: SEXES.includes(sex) ? sex : null, foal_year: year, sire: clip(form.get("sire"), 120), dam: clip(form.get("dam"), 120),
    markings: clip(form.get("markings"), 300),
    ...(SALE.includes(String(form.get("sale_status"))) ? { sale_status: String(form.get("sale_status")) } : {}),
  }, now);
  if (clashes.length) {
    const theirs = clashes.map((k) => `${FIELD_WORDS[k]} is now "${(now as Fields)[k] ?? "empty"}"`).join(", ");
    return stop(`Someone else changed this horse while you had it open: ${theirs}. Nothing was saved yet. Save again to use yours, or change it to match.`, { ...was, ...Object.fromEntries(clashes.map((k) => [k, (now as Fields)[k] ?? null])) });
  }
  if (Object.keys(patch).length) {
    const { data: done, error } = await sb.from("animals").update(patch).eq("id", id).eq("updated_at", seen).select("id");
    if (error) return stop("That didn't save. Check your signal and try again.");
    if (!done?.length) return stop("Someone else saved this horse at the same moment. Save again.");
  }
  revalidatePath("/horses", "layout");
  // 2.101: on a phone the "Saved" line sat at the top of the form, under the keyboard, so a good save looked like nothing
  // happened. Go back to the horse and say so there, where the new values show.
  const back = String(form.get("back") ?? "");
  if (/^\/horses\/[^?#]+(\?[^#]*)?$/.test(back) && !back.includes("..")) {
    const [path, qs = ""] = back.split("?");
    const q = new URLSearchParams(qs); q.set("msg", "edited");
    redirect(`${path}?${q.toString()}`);
  }
  return { saved: true, turn: (last.turn ?? 0) + 1 };
}

// The photo is already in the member's own folder of the "photos" bucket (sent straight from the phone).
export async function setHorsePhoto(animalId: string, path: string): Promise<{ error?: string }> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  if (!path.startsWith(`${me.userId}/horses/`) || path.length > 300) return { error: "That photo didn't upload. Try again." };
  const sb = await editableAnimal(animalId);
  if (!sb) return { error: "Only this horse's owners and people with Can edit can change its photo." };
  const { error } = await sb.from("animals").update({ photo_path: path }).eq("id", animalId);
  if (error) return { error: "The photo uploaded but didn't save to the horse. Try again." };
  revalidatePath("/horses", "layout");
  return {};
}

const FILE_KINDS = ["registration_certificate", "earnings_report", "coggins", "health_certificate", "vaccine_record", "vet_record",
  "show_record", "bill_of_sale", "dna_report", "breeding_certificate", "horse_photo", "other"];
export type HorseFileIn = { path: string; name: string; type: string; size: number; sha256: string };

// Files the browser already put in the member's own folder of the private "records" bucket. Each becomes an uploads
// row tied to this horse (source horse_page), shared with the horse's team, and queued for the reader.
export async function addHorseFiles(animalId: string, kind: string, title: string, files: HorseFileIn[]): Promise<{ error?: string; added?: number; duplicates?: number; paths?: string[] }> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const sb = await editableAnimal(animalId);
  if (!sb) return { error: "Only this horse's owners and people with Can edit can add files." };
  if (!files.length || files.length > 20) return { error: "Pick between 1 and 20 files." };
  const k = FILE_KINDS.includes(kind) ? kind : "other";
  const batch = crypto.randomUUID();
  let added = 0, duplicates = 0;
  const paths: string[] = [];
  for (const f of files) {
    if (!f.path.startsWith(`${me.userId}/horse-files/`) || !/^[0-9a-f]{64}$/.test(f.sha256)) return { error: "A file didn't upload. Try again." };
    const { data, error } = await sb.rpc("upload_create", {
      p_file_path: f.path, p_mime: f.type, p_size: f.size, p_sha256: f.sha256, p_file_name: f.name.slice(0, 200),
      p_kind_hint: k, p_animal_id: animalId, p_visibility: "team", p_batch_id: batch, p_source: "horse_page",
    });
    if (error) {
      if (/HG_UPLOAD_LIMIT/.test(error.message ?? "")) return { error: "That's 200 files today, the daily limit. Add the rest tomorrow.", added };
      return { error: `${f.name} didn't save. Check your signal and try again.`, added };
    }
    const row = (Array.isArray(data) ? data[0] : data) as { upload_id: string; duplicate: boolean };
    if (row.duplicate) {
      // Same file added before: keep the first copy and point callers at it (the new copy is removed).
      duplicates++;
      const { data: first } = await sb.from("uploads").select("file_path").eq("id", row.upload_id).maybeSingle();
      const firstPath = (first as { file_path?: string } | null)?.file_path;
      if (firstPath && firstPath !== f.path) await sb.storage.from("records").remove([f.path]);
      paths.push(firstPath ?? f.path);
    } else { added++; paths.push(f.path); }
    const t = title.trim().slice(0, 120);
    await sb.from("uploads").update({ ...(t ? { title: files.length > 1 ? `${t} (${f.name})` : t } : {}), animal_id: animalId, kind_hint: k }).eq("id", row.upload_id);
  }
  revalidatePath("/horses", "layout");
  return { added, duplicates, paths };
}
