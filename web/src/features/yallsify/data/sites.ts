import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { askOne } from "@core/desk/call";
import type { Site } from "../domain/site";
import { SITE_COLUMNS } from "./columns";

export type SiteBoard = { days: number; sites: number; leads: number; visits: number };
export const siteBoard = (page: string) => askOne<SiteBoard>("site_board", { p_page: page });

export async function pageSites(page: string) {
  const { sb } = await db();
  return loadRows<Site>(sb.from("yallsify_sites").select(SITE_COLUMNS).eq("page_id", page).order("created_at"));
}
