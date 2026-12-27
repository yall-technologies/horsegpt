import "server-only";
import { ask } from "@core/desk/call";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import type { Horse, Person } from "../domain/types";

export const proHorses = (page: string, due = false) => ask<Horse>("pro_horse_list", { p_page: page, p_due: due });

/** The people kept on the page's contact list. */
export async function proPeople(page: string): Promise<Person[]> {
  const { crm_people_max } = await liveNumbers(["crm_people_max"]);
  const list = await ask<Omit<Person, "id"> & { id: string | null }>("crm_list", { p_page: page, p_limit: crm_people_max });
  return list.rows.flatMap((p) => (p.id ? [{ id: p.id, name: p.name, phone: p.phone }] : [])).sort((a, b) => a.name.localeCompare(b.name));
}

/** Horses on the member's own lists here, which they may tie a client's horse to. */
export const horsesICanSee = () => ask<{ id: string; name: string | null; barn_name: string | null }>("my_horses");

/** The page a client's horse belongs to, or null when this member may not see it. */
export async function horseOffice(id: string): Promise<string | null> {
  const { sb } = await db();
  return (await loadRows<{ page_id: string }>(sb.from("pro_horses").select("page_id").eq("id", id).limit(1))).rows[0]?.page_id ?? null;
}
