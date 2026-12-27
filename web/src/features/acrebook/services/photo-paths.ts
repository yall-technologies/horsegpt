import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";

/** The files kept for one photo, or for every photo of a piece of land, read before the rows go. */
export async function photoPaths(what: string, row: string): Promise<string[]> {
  if (what !== "photo" && what !== "parcel") return [];
  const { sb } = await db();
  const r = await loadRows<{ file_path: string }>(sb.from("acrebook_photos").select("file_path").eq(what === "photo" ? "id" : "parcel_id", row).limit(LIST.photos));
  return r.rows.map((x) => x.file_path);
}
