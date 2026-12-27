"use server";
import { redirect } from "next/navigation";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

const TABLES = { device: "ranchwatch_devices", reading: "ranchwatch_readings", alert: "ranchwatch_alerts" } as const;
/** Removes one saved row. A device takes its readings and alerts with it. */
export async function removeRanchRow(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), what = String(f.get("what") ?? "");
  if (!row || !Object.hasOwn(TABLES, what)) return say(false, LOST);
  const r = await dropRow(TABLES[what as keyof typeof TABLES], row);
  if (r.ok && what === "device") redirect("/ranch/watch");
  return after(r, "Removed.", "/ranch/watch", "/ranch/watch/[id]");
}
