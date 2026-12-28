import "server-only";
import { db } from "@core/data/db";
import { loadAll } from "@core/data/safe";
import { addDays, todayIn } from "@/lib/care-dates";
import type { VisitRow } from "../domain/visits";

/** One website's counts for the last so many days. Days are counted on the database's clock. */
export async function siteVisits(site: string, days: number) {
  const { sb } = await db(), since = addDays(todayIn("UTC"), 1 - days);
  return loadAll<VisitRow>((from, to) => sb.from("site_visits").select("day,came_from,visits").eq("site_id", site).gte("day", since).order("day", { ascending: false }).order("came_from").range(from, to));
}
