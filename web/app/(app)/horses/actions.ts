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
  if (files.some((f) => !f.path.startsWith(`${me.userId}/horse-files/`) || !/^[0-9a-f]{64}$/.test(f.sha256))) return { error: "A file didn't upload. Try again." };
  const t = title.trim().slice(0, 120);
  // One call for all the files. The database checks each one, puts it on this horse, and stops at the first it refuses.
  const { data, error } = await sb.rpc("upload_create_many", {
    p_files: files.map((f) => ({ path: f.path, mime: f.type, size: f.size, sha256: f.sha256, name: f.name.slice(0, 200), title: t && files.length > 1 ? `${t} (${f.name})` : t })),
    p_kind_hint: k, p_animal_id: animalId, p_visibility: "team", p_batch_id: crypto.randomUUID(), p_source: "horse_page", p_file_on_horse: true,
  });
  if (error) return { error: "Your files didn't save. Check your signal and try again.", added: 0 };
  let added = 0, duplicates = 0;
  let stopped: { name: string; problem: string } | null = null;
  const paths: string[] = [], copies: string[] = [];
  for (const row of (data ?? []) as { ord: number; upload_id: string | null; duplicate: boolean; first_path: string | null; problem: string | null }[]) {
    const f = files[row.ord - 1];
    if (!f) continue;
    if (!row.upload_id) stopped = { name: f.name, problem: row.problem ?? "" };
    else if (row.duplicate) {
      // Same file added before: keep the first copy and point callers at it (the new copy is removed).
      duplicates++;
      if (row.first_path && row.first_path !== f.path) copies.push(f.path);
      paths.push(row.first_path ?? f.path);
    } else { added++; paths.push(f.path); }
  }
  if (copies.length) await sb.storage.from("records").remove(copies);
  if (stopped) {
    if (/HG_UPLOAD_LIMIT/.test(stopped.problem)) return { error: `That's ${limitIn(stopped.problem) ?? "all your"} files today, the daily limit. Add the rest tomorrow.`, added };
    return { error: `${stopped.name} didn't save. Check your signal and try again.`, added };
  }
  revalidatePath("/horses", "layout");
  return { added, duplicates, paths };
}
