import "server-only";
import { getTz } from "@core/config/tz";
import { supabaseService } from "@core/supabase/service";
import type { FileAs } from "../domain/uploads-data-shared";

/** Marks a member's kept file so the reader files it by itself, and makes sure it is in line. False when it isn't, so nobody is promised a read that won't come. */
export async function markToFile(owner: string, uploadId: string, as: FileAs): Promise<boolean> {
  const { data, error } = (await supabaseService()?.rpc("paper_to_file", { p_owner: owner, p_upload: uploadId, p_as: as, p_tz: await getTz() })) ?? { data: false, error: null };
  if (error) console.error("[uploads] to file:", error.message);
  return data === true;
}
