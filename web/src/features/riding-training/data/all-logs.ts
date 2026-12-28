import "server-only";
// Every session I have logged, however many: records and yearly totals must not stop at one page of rows.
import { cache } from "react";
import { db, loaded, type Loaded } from "@core/data/db";
import type { RideRow } from "../domain/records";
import { num } from "./rides";

const PAGE_ROWS = 1000;
const MOST_PAGES = 100;

export const loadAllRides = cache(async (): Promise<Loaded<RideRow>> => {
  const { sb, userId } = await db();
  const rows: RideRow[] = [];
  if (!userId) return { rows, failed: false };
  for (let page = 0; page < MOST_PAGES; page++) {
    const { data, error } = await sb.from("training_logs").select("id,animal_id,kind,on_date,minutes,distance_m,avg_speed_mps,climb_m,run_time_ms")
      .eq("rider_id", userId).order("on_date").order("id").range(page * PAGE_ROWS, (page + 1) * PAGE_ROWS - 1);
    const out = loaded((data ?? []) as RideRow[], error, "loadAllRides");
    if (out.failed) return { rows: [], failed: true };
    rows.push(...out.rows.map((r) => ({ ...r, distance_m: num(r.distance_m), avg_speed_mps: num(r.avg_speed_mps), climb_m: num(r.climb_m) })));
    if (out.rows.length < PAGE_ROWS) break;
  }
  return { rows, failed: false };
});
