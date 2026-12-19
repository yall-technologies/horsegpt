import "server-only";
import { liveNumbers } from "@core/policy/live";

export type UploadLimits = { files: number; fileMb: number; photoMb: number };

// Files per upload and the largest file and photo, from the admin panel (system_settings). No copy in code.
export async function uploadLimits(): Promise<UploadLimits> {
  const s = await liveNumbers(["horse_files_per_upload", "horse_file_max_mb", "horse_photo_max_mb"] as const);
  return { files: s.horse_files_per_upload, fileMb: s.horse_file_max_mb, photoMb: s.horse_photo_max_mb };
}
