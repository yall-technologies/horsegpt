import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { sites } from "./places";

/** The locations of each barn somebody can send an announcement to. */
export async function sitesOf(barns: readonly string[]): Promise<Record<string, { key: string; label: string }[]>> {
  return Object.fromEntries(await Promise.all(barns.map(async (b) => [b, (await sites(b)).map(({ id, name }) => ({ key: id, label: name }))] as const)));
}
const REMOVED = "A location you removed";
/** The location each announcement was for. The ones for the whole barn aren't in the answer. */
export async function noticeSites(ids: readonly string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const { sb } = await db();
  const r = await loadRows<{ id: string; barn_sites: { name: string } | null }>(sb.from("barn_announcements").select("id,barn_sites(name)").in("id", ids).eq("one_site", true));
  return Object.fromEntries(r.rows.map((a) => [a.id, a.barn_sites?.name ?? REMOVED]));
}
