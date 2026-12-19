"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { editableAnimal } from "../services/editable-animal";
import { NAME_TEXT } from "../domain/text-limits";
import { uploadLimits } from "../services/upload-limits";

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
  const { files: most } = await uploadLimits();
  if (!files.length || files.length > most) return { error: `Pick between 1 and ${most} files.` };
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
    const t = title.trim().slice(0, NAME_TEXT);
    await sb.from("uploads").update({ ...(t ? { title: files.length > 1 ? `${t} (${f.name})` : t } : {}), animal_id: animalId, kind_hint: k }).eq("id", row.upload_id);
  }
  revalidatePath("/horses", "layout");
  return { added, duplicates, paths };
}
