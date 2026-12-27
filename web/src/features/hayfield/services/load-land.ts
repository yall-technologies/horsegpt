import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";

export type Land = { id: string; parcel_label: string };
/** The land saved in AcreBook that a field can be part of. */
export async function loadLand(): Promise<Land[]> {
  const { sb } = await db();
  return (await loadRows<Land>(sb.from("acrebook_parcels").select("id,parcel_label").eq("status", "active").order("parcel_label").limit(LIST.fields))).rows;
}
