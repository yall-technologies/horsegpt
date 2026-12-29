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
  const sb = await supabaseServer();
  const { data, error } = await sb.from("care_records").select("file_paths,version").eq("id", recordId).maybeSingle();
  const record = data as { file_paths: string[] | null; version: number } | null;
  if (error) console.error("add photos", error.message);
  if (error || !record) return { ok: false, message: "The record didn't load, so no photo was added. Try again." };
  const before = record.file_paths ?? [];
  const kept = await addHorseFiles(animalId, "vet_record", title, files);
  if (kept.error || !kept.paths?.length) return { ok: false, message: kept.error ?? "The photos didn't save. Try again." };
  // The version makes the database refuse if somebody changed the record since it was read, so no older photo is dropped.
  const saved = await send<number>("care_record_fix", { p_id: recordId, p: { file_paths: [...new Set([...before, ...kept.paths])] }, p_version: record.version });
  if (!saved.ok) return { ok: false, message: saved.error };
  const unsure = await matchFilePrivacy(recordId);
  await showAgain(animalId);
  const added = new Set(kept.paths.filter((path) => !before.includes(path))).size;
  if (!added) return { ok: true, message: ["That one is on the record already.", unsure].filter(Boolean).join(" ") };
  return { ok: true, message: `${added === 1 ? "The photo is" : `${added} photos are`} on the record.${added < files.length ? " The rest were there already." : ""}${unsure && ` ${unsure}`}` };
}
