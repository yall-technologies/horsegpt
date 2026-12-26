"use server";
import { limitIn } from "@core/policy";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { normalizeBreed } from "@/lib/horse-names";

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
    const { data: added, error } = await sb.from("animals").insert({
      name, registry_ref: ref, breed: normalizeBreed(clip(form.get("breed"), 60)), color: clip(form.get("color"), 40),
      sex: SEXES.includes(sex) ? sex : null, foal_year: year >= 1950 && year <= 2100 ? year : null,
    }).select("id").single();
    if (error?.message.includes("HG_RATE_LIMIT")) return { error: `You've added ${limitIn(error.message) ?? "all the"} horses today, the daily limit. You can add more tomorrow.` };
    if (error || !added) return { error: "The horse wasn't added. Check your signal and try again." };
    // Also tie the horse to its registry record, which is how People finds it. A record belongs to one horse, so when
    // another member's horse already holds it this adds nothing, and my own copy still opens for me.
    await sb.from("horse_links").insert({ animal_id: added.id, registry_horse_id: ref, is_primary: true, matched_by: "user" });
  }
  revalidatePath("/horses");
  redirect(`/horses/${encodeURIComponent(ref)}?name=${encodeURIComponent(name)}&added=1`);
}

// ---------- Owner tools on a horse page: files (details and photos are in features/my-horses) ----------
// All writes go through the member's own session, so the database rules decide who may change what:
// animals_update lets the owner and anyone the owners gave "Can edit"; uploads rows belong to whoever added them.

const UUID = /^[0-9a-f-]{36}$/i;

async function editableAnimal(id: string) {
  if (!UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("can_edit_animal", { p_animal: id });
  return data === true ? sb : null;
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
      if (/HG_UPLOAD_LIMIT/.test(error.message ?? "")) return { error: `That's ${limitIn(error.message) ?? "all your"} files today, the daily limit. Add the rest tomorrow.`, added };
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
