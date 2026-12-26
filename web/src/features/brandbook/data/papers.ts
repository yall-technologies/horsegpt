import "server-only";
import { recordFilesFor, signedLinks } from "@features/uploads-documents/server";
import type { Paper } from "../domain/types";

/** The certificates and photos kept with each inspection, as links that open for a few minutes. Only the person who added a paper sees it. */
export async function papersFor(inspections: string[]): Promise<Map<string, Paper[]>> {
  const files = await recordFilesFor("other", inspections);
  const links = await signedLinks([...files.values()].flat().map((f) => f.file_path));
  return new Map([...files].map(([id, list]) => [id, list.flatMap((f) => { const url = links[f.file_path]; return url ? [{ id: f.id, name: f.file_name ?? "Paper", url }] : []; })]));
}
