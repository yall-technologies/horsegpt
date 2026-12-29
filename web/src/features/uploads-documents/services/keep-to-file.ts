import "server-only";
import { getTz } from "@core/config/tz";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import type { FileAs, UploadFile } from "../domain/uploads-data-shared";
import { createUpload } from "./create-upload";

/** Marks a member's kept file so the reader files it by itself, and makes sure it is in line. False when it isn't, so nobody is promised a read that won't come. */
async function markToFile(owner: string, uploadId: string, as: FileAs): Promise<boolean> {
  const { data, error } = (await supabaseService()?.rpc("paper_to_file", { p_owner: owner, p_upload: uploadId, p_as: as, p_tz: await getTz() })) ?? { data: false, error: null };
  if (error) console.error("[uploads] to file:", error.message);
  return data === true;
}

/** A Coggins paper already in the horse's files, by its stored path. */
export async function keepCogginsToFile(owner: string, path: string): Promise<boolean> {
  const { data, error } = await (await supabaseServer()).from("uploads").select("id").eq("owner_id", owner).eq("file_path", path).maybeSingle();
  if (error) console.error("[uploads] to file:", error.message);
  return data ? markToFile(owner, (data as { id: string }).id, "coggins") : false;
}

/** A flyer just stored in the member's private folder. Null when it waits in line, or the words to show. */
export async function keepFlyerToFile(owner: string, batch: string, file: UploadFile): Promise<string | null> {
  const made = await createUpload(batch, [file], "other");
  if (!made.ok) return made.error;
  const id = made.data[0]?.uploadId;
  return id && (await markToFile(owner, id, "event_flyer")) ? null : "The flyer is saved in your Uploads, but it isn't in line to be read. Try again in a minute.";
}
