import "server-only";
import { ask } from "@core/desk/call";
import { db } from "@core/data/db";
import { readBatches } from "@core/data/batches";
import { loadAll, loadRows } from "@core/data/safe";
import type { Horse, Person } from "../domain/types";

export async function proHorses(page: string, due = false) {
  const { sb } = await db();
  return loadAll<Horse>((from, to) => sb.rpc("pro_horse_list", { p_page: page, p_due: due }).range(from, to));
}

/** The people kept on the page's contact list. */
export async function proPeople(page: string): Promise<Person[]> {
  const list = await readBatches((from, to) => ask<Omit<Person, "id"> & { id: string | null }>("crm_list", { p_page: page, p_skip: from, p_limit: to - from + 1 }));
  return list.rows.flatMap((p) => (p.id ? [{ id: p.id, name: p.name, phone: p.phone }] : [])).sort((a, b) => a.name.localeCompare(b.name));
}

/** Horses on the member's own lists here, which they may tie a client's horse to. */
export const horsesICanSee = () => ask<{ id: string; name: string | null; barn_name: string | null }>("my_horses");

/** The page a client's horse belongs to, or null when this member may not see it. */
export async function horseOffice(id: string): Promise<string | null> {
  const { sb } = await db();
  return (await loadRows<{ page_id: string }>(sb.from("pro_horses").select("page_id").eq("id", id).limit(1))).rows[0]?.page_id ?? null;
}
