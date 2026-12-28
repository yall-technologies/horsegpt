import "server-only";
import { recordFilesFor, signedLinks } from "@features/uploads-documents/server";
import { db } from "@core/data/db";
import type { Paper } from "../domain/types";

/** The certificates and photos kept with each inspection, as links that open for a few minutes. Only the person who added a paper sees it. */
export async function papersFor(inspections: string[]): Promise<Map<string, Paper[]>> {
  const files = await recordFilesFor("other", inspections);
  const links = await signedLinks([...files.values()].flat().map((f) => f.file_path));
  return new Map([...files].map(([id, list]) => [id, list.flatMap((f) => { const url = links[f.file_path]; return url ? [{ id: f.id, name: f.file_name ?? "Paper", url }] : []; })]));
}
/** Takes the files of a deleted inspection out of the member's own folder. The inspection is gone by then, so a file that stays behind is only logged. */
export async function dropPapers(paths: string[]): Promise<void> {
  if (!paths.length) return;
  const { sb } = await db(), { error } = await sb.storage.from("records").remove(paths);
  if (error) console.error("brand papers not removed", error.message);
}
