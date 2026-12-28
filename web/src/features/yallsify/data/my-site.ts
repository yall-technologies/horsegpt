import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { myDeskPages, type DeskPage } from "@core/desk/pages";
import type { Site } from "../domain/site";
import { SITE_COLUMNS } from "./columns";

type Found = { state: "no-page" } | { state: "gone" } | { state: "error" } | { state: "ok"; site: Site; page: DeskPage };

/** A website by its address, only when one of the pages I run owns it. */
export async function mySite(slug: string): Promise<Found> {
  const pages = await myDeskPages();
  if (!pages.length) return { state: "no-page" };
  const { sb } = await db();
  const found = await loadRows<Site>(sb.from("yallsify_sites").select(SITE_COLUMNS).eq("slug", slug).in("page_id", pages.map((p) => p.id)).limit(1));
  if (found.state === "error") return { state: "error" };
  const site = found.rows[0], page = pages.find((p) => p.id === site?.page_id);
  return site && page ? { state: "ok", site, page } : { state: "gone" };
}
