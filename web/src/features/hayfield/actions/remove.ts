"use server";
import { redirect } from "next/navigation";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

const TABLES = { job: "hayfield_jobs", grazing: "hayfield_grazing", hay: "hayfield_lots", water: "hayfield_waters", log: "hayfield_water_logs", field: "hayfield_fields" } as const;
/** Removes one saved row of HayField. A field takes its jobs and grazing with it. */
export async function removeHayRow(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), what = String(f.get("what") ?? "");
  if (!row || !Object.hasOwn(TABLES, what)) return say(false, LOST);
  const r = await dropRow(TABLES[what as keyof typeof TABLES], row);
  if (r.ok && what === "field") redirect("/hay");
  return after(r, "Removed.", "/hay", "/hay/stock", "/hay/water", "/hay/fields/[id]");
}
