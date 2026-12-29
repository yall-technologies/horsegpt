import "server-only";
import type { UploadFile } from "../domain/uploads-data-shared";
import { createUpload } from "./create-upload";
import { markToFile } from "./mark-to-file";

/** A flyer just stored in the member's private folder. Null when it waits in line, or the words to show. */
export async function keepFlyerToFile(owner: string, batch: string, file: UploadFile): Promise<string | null> {
  const made = await createUpload(batch, [file], "other");
  if (!made.ok) return made.error;
  const id = made.data[0]?.uploadId;
  return id && (await markToFile(owner, id, "event_flyer")) ? null : "The flyer is saved in your Uploads, but it isn't in line to be read. Try again in a minute.";
}
