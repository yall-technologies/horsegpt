import "server-only";
import { mineOnly } from "@/lib/data/land-rights";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { cornersOf } from "@core/map/shape";
import { LIST } from "../config/limits";
import type { Named } from "./rows";

/** The land and cameras a device can be tied to. */
export async function loadChoices() {
  const [{ sb }, mine] = await Promise.all([db(), mineOnly()]);
  const [land, cameras] = await Promise.all([
    loadRows<{ id: string; parcel_label: string; map_json: unknown }>(sb.from("acrebook_parcels").select("id,parcel_label,map_json").or(mine).eq("status", "active").order("parcel_label").limit(LIST.land)),
    loadRows<Named>(sb.from("barn_cameras").select("id,name").order("name").limit(LIST.cameras)),
  ]);
  return { land: land.rows.map((p): Named => ({ id: p.id, name: p.parcel_label })), cameras: cameras.rows, near: land.rows.flatMap((p) => cornersOf(p.map_json)) };
}
export type Choices = Awaited<ReturnType<typeof loadChoices>>;
