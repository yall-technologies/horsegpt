import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type DeskPage = { id: string; name: string; slug: string; kind: string; owner_id: string };

/** Every business, farm or trainer page I run: my own, and those whose owner made me an admin. */
export const myDeskPages = cache(async (): Promise<DeskPage[]> => {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.rpc("my_page_ids");
  const ids = ((data ?? []) as (string | { my_page_ids: string })[]).map((r) => (typeof r === "string" ? r : r.my_page_ids));
  if (!ids.length) return [];
  return (await loadRows<DeskPage>(sb.from("profiles").select("id,name,slug,kind,owner_id").in("id", ids).neq("kind", "event").order("name"))).rows;
});

/** The page a screen works for: the one asked for when I run it, or my first. */
export async function deskPage(asked: string | undefined): Promise<{ page: DeskPage | null; pages: DeskPage[] }> {
  const pages = await myDeskPages();
  return { page: pages.find((p) => p.id === asked) ?? (asked ? null : pages[0]) ?? null, pages };
}
