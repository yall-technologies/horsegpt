"use server";
import { addHorseFiles } from "@/app/(app)/horses/actions";
import { supabaseServer } from "@core/supabase/server";
import { send } from "../data/call";
import { matchFilePrivacy } from "../services/file-privacy";
import { showAgain } from "../services/show-again";
import type { SentFile } from "../domain/photo-upload";
import type { ActionResult } from "../domain/result";

/** Files photos on the horse, then hangs them on one record, so whoever may see the record's horse can open them. */
export async function addPhotosAction(recordId: string, animalId: string, title: string, files: SentFile[]): Promise<ActionResult> {
  const kept = await addHorseFiles(animalId, "vet_record", title, files);
  if (kept.error || !kept.paths?.length) return { ok: false, message: kept.error ?? "The photos didn't save. Try again." };
  const sb = await supabaseServer();
  const { data } = await sb.from("care_records").select("file_paths").eq("id", recordId).maybeSingle();
  const before = (data as { file_paths: string[] | null } | null)?.file_paths ?? [];
  const saved = await send<number>("care_record_fix", { p_id: recordId, p: { file_paths: [...new Set([...before, ...kept.paths])] } });
  if (!saved.ok) return { ok: false, message: saved.error };
  await matchFilePrivacy(recordId);
  await showAgain(animalId);
  const added = new Set(kept.paths.filter((path) => !before.includes(path))).size;
  if (!added) return { ok: true, message: "That one is on the record already." };
  return { ok: true, message: `${added === 1 ? "The photo is" : `${added} photos are`} on the record.${added < files.length ? " The rest were there already." : ""}` };
}
