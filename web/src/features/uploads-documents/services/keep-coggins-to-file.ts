import "server-only";
import { markToFile } from "./mark-to-file";
import { uploadAt } from "./upload-at";

/** A Coggins paper already in the horse's files, by its stored path: the reader files it by itself. False when it isn't in line. */
export async function keepCogginsToFile(owner: string, path: string): Promise<boolean> {
  const id = await uploadAt(owner, path);
  return id ? markToFile(owner, id, "coggins") : false;
}
