import "server-only";
import type { UploadFile } from "../domain/uploads-data-shared";
import { readUploadedFile } from "./read-uploaded-file";
import { WhoWasAsked } from "./who-was-asked";

/** Reads one stored file, and says noAi when no AI was allowed or reachable, so the file can wait without using a try. */
export async function readIfAi(file: UploadFile, bytes: Uint8Array | null) {
  const who = new WhoWasAsked();
  const r = await readUploadedFile(file, bytes, who);
  return { ...r, noAi: !r.read && who.noAi };
}
