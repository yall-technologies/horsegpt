import "server-only";
import type { RunCard } from "../domain/run-types";
import { signedUrls } from "./signed-urls";

/** Signed links for the runs' poster pictures, by poster path. */
export async function runPictures(runs: RunCard[]): Promise<Record<string, string>> {
  return signedUrls(runs.flatMap((r) => (r.poster_path ? [r.poster_path] : [])));
}
