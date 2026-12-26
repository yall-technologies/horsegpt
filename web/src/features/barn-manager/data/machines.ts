import "server-only";
import { cache } from "react";
import type { Serviced } from "../domain/service";
import { barnRows } from "./rows";

export type Machine = Serviced & { id: string; name: string; kind: string; kind_key: string | null; serial: string | null; site_id: string | null; state: string; photo_paths: string[]; notes: string | null };
const COLUMNS = "id,name,kind,kind_key,serial,site_id,state,photo_paths,notes,meter,meter_unit,service_every,service_days,serviced_at,serviced_on";
const TACK: ReadonlySet<string> = new Set(["saddle", "bridle", "tack", "blanket"]);

/** Tools, tractors and trailers. Saddles and blankets have their own screen. */
export const machines = cache(async (barn: string) => {
  const r = await barnRows<Machine>("equipment", COLUMNS, barn, { order: "name" });
  return { ...r, rows: r.rows.filter((m) => !TACK.has(m.kind)).map((m) => ({ ...m, photo_paths: m.photo_paths ?? [] })) };
});
