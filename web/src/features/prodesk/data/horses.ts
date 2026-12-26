import "server-only";
import { ask } from "@core/desk/call";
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
