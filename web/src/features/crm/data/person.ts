import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Person } from "../domain/person";
import { everyone } from "./everyone";

export type Kept = { id: string; page_id: string; member_id: string | null; name: string | null; phone: string | null; email: string | null; stage: string; tags: string[]; source: string; about: string | null; do_not_contact: boolean; next_on: string | null; next_what: string | null; hidden_at: string | null };
const COLUMNS = "id,page_id,member_id,name,phone,email,stage,tags,source,about,do_not_contact,next_on,next_what,hidden_at";

export async function keptRow(id: string) {
  const { sb } = await db();
  return loadRows<Kept>(sb.from("crm_people").select(COLUMNS).eq("id", id).limit(1));
}

/** A member's name and contact are never kept on the row: they come from the list, only while shared. */
export async function memberNow(kept: Kept): Promise<Person | null> {
  const same = (p: Person) => p.id === kept.id;
  return (await everyone(kept.page_id, (rows) => rows.some(same), kept.hidden_at ? "off" : undefined)).rows.find(same) ?? null;
}
