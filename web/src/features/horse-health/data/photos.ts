import "server-only";
import { signedLinks } from "@features/uploads-documents/server";
import type { CareRecord } from "@/lib/data/care";

export type RecordPhoto = { path: string; url: string; pdf: boolean };

/** Short-lived links to the photos and papers on these records, by record. A file this member can't open is left out. */
export async function recordPhotos(records: CareRecord[]): Promise<Map<string, RecordPhoto[]>> {
  const pathsOf = (r: CareRecord) => [...new Set([...(r.filePaths ?? []), ...(r.details.filePath ? [r.details.filePath] : [])])];
  const links = await signedLinks([...new Set(records.flatMap(pathsOf))]);
  return new Map(records.map((r) => [r.id, pathsOf(r).flatMap((path) => (links[path] ? [{ path, url: links[path], pdf: /\.pdf$/i.test(path) }] : []))]));
}
