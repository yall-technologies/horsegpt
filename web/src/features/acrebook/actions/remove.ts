"use server";
import { redirect } from "next/navigation";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { dropFiles } from "../services/drop-files";
import { photoPaths } from "../services/photo-paths";

const TABLES = { lease: "acrebook_leases", rent: "acrebook_rents", date: "acrebook_dates", value: "acrebook_values", photo: "acrebook_photos", parcel: "acrebook_parcels" } as const;
/** Removes one saved row of AcreBook. Land takes everything saved under it. */
export async function removeAcreRow(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), what = String(f.get("what") ?? "");
  if (!row || !Object.hasOwn(TABLES, what)) return say(false, LOST);
  const files = await photoPaths(what, row);
  const r = await dropRow(TABLES[what as keyof typeof TABLES], row);
  if (r.ok) await dropFiles(files);
  if (r.ok && what === "parcel") redirect("/acres");
  return after(r, "Removed.", "/acres", "/acres/[id]");
}
